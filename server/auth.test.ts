import { describe, expect, it } from 'vitest';
import { garmrAuth, signIn, testApp, type Harness } from './test-support.ts';

const DAY = 24 * 60 * 60 * 1000;

async function startLogin({ app, idp }: Harness) {
  const res = await app.request('/auth/login');
  expect(res.status).toBe(302);
  return { res, state: idp.started.at(-1)!.state };
}

const sessionCookie = (res: Response) => /physcal_session=([^;]+)/.exec(res.headers.get('set-cookie') ?? '')?.[1];

describe('sign in with Garmr', () => {
  it('sends the browser to Garmr with a fresh state, nonce and PKCE verifier', async () => {
    const h = testApp();

    const { res } = await startLogin(h);

    expect(res.headers.get('location')).toBe(`https://garmr.test/oidc/auth?state=${h.idp.started[0].state}`);
    const { state, nonce, codeVerifier } = h.idp.started[0];
    expect(new Set([state, nonce, codeVerifier]).size).toBe(3);
    await startLogin(h);
    expect(h.idp.started[1].state).not.toBe(state);
  });

  it('signs the User in after Garmr redirects back, and /api/me then knows them', async () => {
    const h = testApp();
    const { state } = await startLogin(h);

    const res = await h.app.request(`/auth/callback?code=abc&state=${state}`);

    expect(res.status).toBe(302);
    expect(res.headers.get('location')).toBe('/');
    const setCookie = res.headers.get('set-cookie')!;
    expect(setCookie).toMatch(/HttpOnly/i);
    expect(setCookie).toMatch(/SameSite=Lax/i);
    expect(setCookie).toMatch(/Path=\//i);
    const me = await h.app.request('/api/me', { headers: { cookie: `physcal_session=${sessionCookie(res)}` } });
    expect(me.status).toBe(200);
    expect(await me.json()).toMatchObject({ name: 'Ana', email: 'ana@example.com' });
  });

  it('hands Garmr the verifier, nonce and state it issued for that attempt', async () => {
    const h = testApp();
    const { state } = await startLogin(h);

    await h.app.request(`/auth/callback?code=abc&state=${state}`);

    expect(h.idp.checked[0].attempt).toEqual(h.idp.started[0]);
    expect(h.idp.checked[0].url.searchParams.get('code')).toBe('abc');
  });

  it('marks the cookie Secure when the app is served over https', async () => {
    const h = testApp({ publicUrl: 'https://physcal.rabb.com.br' });
    const { state } = await startLogin(h);

    const res = await h.app.request(`/auth/callback?code=abc&state=${state}`);

    expect(res.headers.get('set-cookie')).toMatch(/Secure/i);
  });

  it('recognises a returning User by their Garmr id and refreshes their name and email', async () => {
    const h = testApp();
    const first = await (await h.app.request('/api/me', { headers: { cookie: await signIn(h) } })).json();
    h.idp.result = { sub: 'garmr-1', email: 'ana.new@example.com', name: 'Ana Maria' };

    const second = await (await h.app.request('/api/me', { headers: { cookie: await signIn(h) } })).json();

    expect(second).toMatchObject({ id: first.id, name: 'Ana Maria', email: 'ana.new@example.com' });
  });

  it('keeps two Garmr users apart, even with the same email', async () => {
    const h = testApp();
    const ana = await (await h.app.request('/api/me', { headers: { cookie: await signIn(h) } })).json();
    h.idp.result = { sub: 'garmr-2', email: 'ana@example.com', name: 'Other Ana' };

    const other = await (await h.app.request('/api/me', { headers: { cookie: await signIn(h) } })).json();

    expect(other.id).not.toBe(ana.id);
  });

  it('refuses a callback whose state was never issued, and signs nobody in', async () => {
    const { app } = testApp();

    const res = await app.request('/auth/callback?code=abc&state=forged');

    expect(res.headers.get('location')).toBe('/?auth_error=failed');
    expect(sessionCookie(res)).toBeUndefined();
  });

  it('accepts each state once, so a replayed callback is refused', async () => {
    const h = testApp();
    const { state } = await startLogin(h);
    await h.app.request(`/auth/callback?code=abc&state=${state}`);

    const replay = await h.app.request(`/auth/callback?code=abc&state=${state}`);

    expect(replay.headers.get('location')).toBe('/?auth_error=failed');
    expect(sessionCookie(replay)).toBeUndefined();
  });

  it('refuses a callback that arrives after the sign-in attempt expired', async () => {
    const h = testApp();
    const { state } = await startLogin(h);
    h.clock.now += 11 * 60 * 1000;

    const res = await h.app.request(`/auth/callback?code=abc&state=${state}`);

    expect(res.headers.get('location')).toBe('/?auth_error=failed');
  });

  it('tells the User when Garmr says they have no Access', async () => {
    const h = testApp();
    const { state } = await startLogin(h);

    const res = await h.app.request(`/auth/callback?error=access_denied&state=${state}`);

    expect(res.headers.get('location')).toBe('/?auth_error=access_denied');
    expect(sessionCookie(res)).toBeUndefined();
    expect(h.idp.checked).toHaveLength(0);
  });

  it('signs nobody in when Garmr rejects the code exchange', async () => {
    const h = testApp();
    h.idp.result = new Error('invalid_grant');
    const { state } = await startLogin(h);

    const res = await h.app.request(`/auth/callback?code=abc&state=${state}`);

    expect(res.headers.get('location')).toBe('/?auth_error=failed');
    expect(sessionCookie(res)).toBeUndefined();
  });
});

describe('/api/me', () => {
  it('is 401 without a session', async () => {
    const res = await testApp().app.request('/api/me');

    expect(res.status).toBe(401);
    expect(await res.json()).toEqual({ error: 'unauthenticated' });
  });

  it('is 401 for a session cookie the server never issued', async () => {
    const res = await testApp().app.request('/api/me', { headers: { cookie: 'physcal_session=guess' } });

    expect(res.status).toBe(401);
  });

  it('is 401 once the session has expired', async () => {
    const h = testApp();
    const cookie = await signIn(h);
    h.clock.now += 8 * DAY;

    expect((await h.app.request('/api/me', { headers: { cookie } })).status).toBe(401);
  });

  it('still works shortly before the session expires', async () => {
    const h = testApp();
    const cookie = await signIn(h);
    h.clock.now += 6 * DAY;

    expect((await h.app.request('/api/me', { headers: { cookie } })).status).toBe(200);
  });
});

describe('log out', () => {
  it('ends the session on the server, not just in the browser', async () => {
    const h = testApp();
    const cookie = await signIn(h);

    const res = await h.app.request('/auth/logout', { method: 'POST', headers: { cookie } });

    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ redirect: 'https://garmr.test/logout' }); // Garmr ends its session too
    expect(res.headers.get('set-cookie')).toMatch(/physcal_session=;|Max-Age=0/i);
    expect((await h.app.request('/api/me', { headers: { cookie } })).status).toBe(401);
  });

  it('is harmless without a session', async () => {
    expect((await testApp().app.request('/auth/logout', { method: 'POST' })).status).toBe(200);
  });
});

describe('Garmr reports a sign-out', () => {
  const notice = (h: Harness, sub: string, authorization = garmrAuth) =>
    h.app.request('/auth/backchannel-logout', {
      method: 'POST',
      headers: { authorization, 'content-type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ sub }),
    });

  it('ends every session of that User, on every device, and leaves other Users alone', async () => {
    const h = testApp();
    const laptop = await signIn(h);
    const phone = await signIn(h);
    h.idp.result = { sub: 'garmr-2', email: 'bia@example.com', name: 'Bia' };
    const bia = await signIn(h);

    expect((await notice(h, 'garmr-1')).status).toBe(204);

    for (const cookie of [laptop, phone]) expect((await h.app.request('/api/me', { headers: { cookie } })).status).toBe(401);
    expect((await h.app.request('/api/me', { headers: { cookie: bia } })).status).toBe(200);
  });

  it('refuses anyone who cannot prove they are Garmr, and changes nothing', async () => {
    const h = testApp();
    const cookie = await signIn(h);

    for (const authorization of ['', 'Basic bm9wZTpub3Bl', `${garmrAuth}x`]) {
      expect((await notice(h, 'garmr-1', authorization)).status).toBe(401);
    }

    expect((await h.app.request('/api/me', { headers: { cookie } })).status).toBe(200);
  });

  it('answers 400 when no User is named', async () => {
    expect((await notice(testApp(), '')).status).toBe(400);
  });
});
