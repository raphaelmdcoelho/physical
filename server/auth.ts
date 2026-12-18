import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import type Database from 'better-sqlite3';
import type { Context, Hono } from 'hono';
import { deleteCookie, getCookie, setCookie } from 'hono/cookie';

export interface Identity {
  sub: string;
  email: string;
  name: string;
}

/** What one sign-in needs to remember between sending the browser to Garmr and its return. */
export interface LoginAttempt {
  state: string;
  nonce: string;
  codeVerifier: string;
}

/** Garmr, as the server sees it. Swapped for a fake in tests. */
export interface IdentityProvider {
  authorizationUrl(attempt: LoginAttempt): Promise<URL>;
  /** Exchanges the callback's code and checks state, nonce and PKCE; rejects if anything is off. */
  identify(callbackUrl: URL, attempt: LoginAttempt): Promise<Identity>;
}

interface Options {
  db: Database.Database;
  idp: IdentityProvider;
  /** The address browsers use, e.g. https://physcal.rabb.com.br: the proxy hides it from the server's own URL. */
  publicUrl: string;
  /** Physcal's own Garmr credentials: Garmr proves itself with them when it reports a sign-out. */
  garmrClient: { clientId: string; clientSecret: string };
  /** Where the browser goes after leaving Physcal: Garmr ends its own session there, so the next visit needs a real sign-in. */
  garmrLogoutUrl: string;
  now: () => number;
}

const COOKIE = 'physcal_session';
const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000; // a backstop: Garmr normally ends sessions at sign-out, and a revoked Access ends here at the latest
const ATTEMPT_TTL_MS = 10 * 60 * 1000;

const token = () => randomBytes(32).toString('base64url'); // 43 chars: also a valid PKCE verifier
const hash = (t: string) => createHash('sha256').update(t).digest('hex');

export interface SessionUser {
  id: number;
  name: string;
  email: string;
  /** null until the User completes the Profile form. */
  gender: 'male' | 'female' | null;
  birthdate: string | null;
}

/** The signed-in User for a request, or undefined. Later API routes use this to scope their data. */
export function currentUser(db: Database.Database, c: Context, now: () => number): SessionUser | undefined {
  const t = getCookie(c, COOKIE);
  if (!t) return undefined;
  return db
    .prepare(
      `SELECT u.id, u.name, u.email, u.gender, u.birthdate FROM sessions s JOIN users u ON u.id = s.user_id
       WHERE s.token_hash = ? AND s.expires_at > ?`,
    )
    .get(hash(t), now()) as SessionUser | undefined;
}

export function registerAuth(app: Hono, { db, idp, publicUrl, garmrClient, garmrLogoutUrl, now }: Options) {
  const secure = publicUrl.startsWith('https://');
  const fail = (c: Context, code: 'failed' | 'access_denied') => c.redirect(`/?auth_error=${code}`);

  // shortcut: nothing caps pending attempts, so a script could grow this table for 10 minutes; add a per-IP limit if Physcal is ever public.
  app.get('/auth/login', async (c) => {
    db.prepare('DELETE FROM login_attempts WHERE expires_at <= ?').run(now());
    const attempt: LoginAttempt = { state: token(), nonce: token(), codeVerifier: token() };
    db.prepare('INSERT INTO login_attempts (state, nonce, code_verifier, expires_at) VALUES (?, ?, ?, ?)').run(
      attempt.state,
      attempt.nonce,
      attempt.codeVerifier,
      now() + ATTEMPT_TTL_MS,
    );
    try {
      return c.redirect((await idp.authorizationUrl(attempt)).href);
    } catch (err) {
      console.error('Sign-in: could not reach Garmr', err);
      return fail(c, 'failed'); // Garmr unreachable or misconfigured
    }
  });

  app.get('/auth/callback', async (c) => {
    const search = new URL(c.req.url).search;
    const state = c.req.query('state') ?? '';
    // Deleting while reading makes a state single-use, even for two requests racing.
    const row = db
      .prepare('DELETE FROM login_attempts WHERE state = ? RETURNING nonce, code_verifier AS codeVerifier, expires_at AS expiresAt')
      .get(state) as { nonce: string; codeVerifier: string; expiresAt: number } | undefined;
    if (!row || row.expiresAt <= now()) return fail(c, 'failed');
    if (c.req.query('error')) return fail(c, c.req.query('error') === 'access_denied' ? 'access_denied' : 'failed');

    let identity: Identity;
    try {
      identity = await idp.identify(new URL(`/auth/callback${search}`, publicUrl), {
        state,
        nonce: row.nonce,
        codeVerifier: row.codeVerifier,
      });
    } catch (err) {
      console.error('Sign-in: Garmr rejected the code exchange', err);
      return fail(c, 'failed');
    }

    const { id } = db
      .prepare(
        `INSERT INTO users (garmr_sub, email, name, created_at) VALUES (?, ?, ?, ?)
         ON CONFLICT (garmr_sub) DO UPDATE SET email = excluded.email, name = excluded.name
         RETURNING id`,
      )
      .get(identity.sub, identity.email, identity.name, now()) as { id: number };

    db.prepare('DELETE FROM sessions WHERE expires_at <= ?').run(now());
    const sessionToken = token();
    db.prepare('INSERT INTO sessions (token_hash, user_id, expires_at) VALUES (?, ?, ?)').run(
      hash(sessionToken),
      id,
      now() + SESSION_TTL_MS,
    );
    setCookie(c, COOKIE, sessionToken, { httpOnly: true, sameSite: 'Lax', path: '/', secure, maxAge: SESSION_TTL_MS / 1000 });
    return c.redirect('/');
  });

  app.post('/auth/logout', (c) => {
    const t = getCookie(c, COOKIE);
    if (t) db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(hash(t));
    deleteCookie(c, COOKIE, { path: '/', secure });
    return c.json({ redirect: garmrLogoutUrl });
  });

  // Garmr calls this when someone signs out there, so a Physcal session never outlives the Garmr one it came from.
  app.post('/auth/backchannel-logout', async (c) => {
    const expected = hash(`Basic ${Buffer.from(`${garmrClient.clientId}:${garmrClient.clientSecret}`).toString('base64')}`);
    const given = hash(c.req.header('authorization') ?? '');
    if (!timingSafeEqual(Buffer.from(expected), Buffer.from(given))) return c.body(null, 401);
    const sub = String((await c.req.parseBody()).sub ?? '');
    if (!sub) return c.body(null, 400);
    db.prepare('DELETE FROM sessions WHERE user_id IN (SELECT id FROM users WHERE garmr_sub = ?)').run(sub);
    return c.body(null, 204);
  });

  app.get('/api/me', (c) => {
    const user = currentUser(db, c, now);
    return user ? c.json(user) : c.json({ error: 'unauthenticated' }, 401);
  });
}
