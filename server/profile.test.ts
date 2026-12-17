import { describe, expect, it } from 'vitest';
import { signIn, testApp, type Harness } from './test-support.ts';

const put = (h: Harness, cookie: string | undefined, body: unknown) =>
  h.app.request('/api/profile', {
    method: 'PUT',
    headers: { 'content-type': 'application/json', ...(cookie ? { cookie } : {}) },
    body: JSON.stringify(body),
  });

const me = async (h: Harness, cookie: string) => (await h.app.request('/api/me', { headers: { cookie } })).json();

describe('Profile', () => {
  it('is empty for a User who has just signed in, so the app can ask for it', async () => {
    const h = testApp();

    expect(await me(h, await signIn(h))).toMatchObject({ gender: null, birthdate: null });
  });

  it('is saved and then returned by /api/me, also after signing in again', async () => {
    const h = testApp();
    const cookie = await signIn(h);

    const res = await put(h, cookie, { gender: 'female', birthdate: '1990-05-17' });

    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ gender: 'female', birthdate: '1990-05-17' });
    expect(await me(h, await signIn(h))).toMatchObject({ gender: 'female', birthdate: '1990-05-17' });
  });

  it('can be changed later, for example the gender from the header', async () => {
    const h = testApp();
    const cookie = await signIn(h);
    await put(h, cookie, { gender: 'female', birthdate: '1990-05-17' });

    await put(h, cookie, { gender: 'male', birthdate: '1990-05-17' });

    expect(await me(h, cookie)).toMatchObject({ gender: 'male', birthdate: '1990-05-17' });
  });

  it('belongs to one User only', async () => {
    const h = testApp();
    const ana = await signIn(h);
    await put(h, ana, { gender: 'female', birthdate: '1990-05-17' });
    h.idp.result = { sub: 'garmr-2', email: 'bob@example.com', name: 'Bob' };

    expect(await me(h, await signIn(h))).toMatchObject({ gender: null, birthdate: null });
  });

  it('needs a signed-in User', async () => {
    const res = await put(testApp(), undefined, { gender: 'male', birthdate: '1990-05-17' });

    expect(res.status).toBe(401);
  });

  it.each([
    ['an unknown gender', { gender: 'other', birthdate: '1990-05-17' }],
    ['a missing gender', { birthdate: '1990-05-17' }],
    ['a missing birthdate', { gender: 'male' }],
    ['a birthdate that is not a date', { gender: 'male', birthdate: 'yesterday' }],
    ['a day that does not exist', { gender: 'male', birthdate: '1990-02-31' }],
    ['a birthdate in the future', { gender: 'male', birthdate: '2030-01-01' }],
    ['a birthdate before 1900', { gender: 'male', birthdate: '1899-12-31' }],
    ['a body that is not an object', 'male'],
  ])('rejects %s and keeps the saved Profile', async (_label, body) => {
    const h = testApp();
    const cookie = await signIn(h);
    await put(h, cookie, { gender: 'female', birthdate: '1990-05-17' });

    const res = await put(h, cookie, body);

    expect(res.status).toBe(400);
    expect(await me(h, cookie)).toMatchObject({ gender: 'female', birthdate: '1990-05-17' });
  });

  it("accepts today's date even when it is already tomorrow in UTC", async () => {
    const h = testApp();
    const cookie = await signIn(h);
    const tomorrow = new Date(h.clock.now + 24 * 60 * 60 * 1000).toISOString().slice(0, 10);

    expect((await put(h, cookie, { gender: 'male', birthdate: tomorrow })).status).toBe(200);
  });

  it('rejects a body that is not JSON', async () => {
    const h = testApp();
    const res = await h.app.request('/api/profile', { method: 'PUT', headers: { cookie: await signIn(h) }, body: 'not json' });

    expect(res.status).toBe(400);
  });
});
