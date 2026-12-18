import Database from 'better-sqlite3';
import { createApp } from './app.ts';
import type { Identity, IdentityProvider, LoginAttempt } from './auth.ts';
import { migrate } from './migrate.ts';

/** Stands in for Garmr, the one external boundary: records what the server asks of it and returns what a test sets. */
export function fakeIdp() {
  const idp: IdentityProvider & { started: LoginAttempt[]; checked: { url: URL; attempt: LoginAttempt }[]; result: Identity | Error } = {
    started: [] as LoginAttempt[],
    checked: [] as { url: URL; attempt: LoginAttempt }[],
    result: { sub: 'garmr-1', email: 'ana@example.com', name: 'Ana' } as Identity | Error,
    async authorizationUrl(attempt: LoginAttempt) {
      idp.started.push(attempt);
      return new URL(`https://garmr.test/oidc/auth?state=${attempt.state}`);
    },
    async identify(url: URL, attempt: LoginAttempt) {
      idp.checked.push({ url, attempt });
      if (idp.result instanceof Error) throw idp.result;
      return idp.result;
    },
  };
  return idp;
}

export const GARMR_CLIENT = { clientId: 'physcal-id', clientSecret: 'physcal-secret' };
export const garmrAuth = `Basic ${Buffer.from('physcal-id:physcal-secret').toString('base64')}`;

export function testApp(opts: { publicUrl?: string } = {}) {
  const db = new Database(':memory:');
  migrate(db);
  const idp = fakeIdp();
  const clock = { now: 1_800_000_000_000 };
  const app = createApp({ db, idp, publicUrl: opts.publicUrl ?? 'http://physcal.test', garmrClient: GARMR_CLIENT, garmrLogoutUrl: 'https://garmr.test/logout', now: () => clock.now });
  return { app, db, idp, clock };
}

export type Harness = ReturnType<typeof testApp>;

/** Runs a whole sign-in and returns the cookie header to send on later requests. */
export async function signIn(h: Harness) {
  await h.app.request('/auth/login');
  const { state } = h.idp.started.at(-1)!;
  const res = await h.app.request(`/auth/callback?code=abc&state=${state}`);
  return `physcal_session=${/physcal_session=([^;]+)/.exec(res.headers.get('set-cookie') ?? '')?.[1]}`;
}
