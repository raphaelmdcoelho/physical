import { describe, expect, it } from 'vitest';
import { MEASURES as CLIENT_MEASURES } from '../src/lib/types.ts';
import { MEASURES } from './months.ts';
import { signIn, testApp, type Harness } from './test-support.ts';

const entry = { weight: 80, height: 180, bodyFat: 18.5, measures: { chest: 100, rArm: 35.5, lArm: 35 } };

const put = (h: Harness, cookie: string | undefined, month: string, body: unknown) =>
  h.app.request(`/api/months/${month}`, {
    method: 'PUT',
    headers: { 'content-type': 'application/json', ...(cookie ? { cookie } : {}) },
    body: JSON.stringify(body),
  });
const all = async (h: Harness, cookie: string) => (await h.app.request('/api/months', { headers: { cookie } })).json();
const asBob = (h: Harness) => {
  h.idp.result = { sub: 'garmr-2', email: 'bob@example.com', name: 'Bob' };
  return signIn(h);
};

describe('Month Entries', () => {
  it('track exactly the Measures the app shows', () => {
    expect([...MEASURES].sort()).toEqual([...CLIENT_MEASURES].sort());
  });

  it('start empty', async () => {
    const h = testApp();

    expect(await all(h, await signIn(h))).toEqual({});
  });

  it('are saved for a month and listed by month', async () => {
    const h = testApp();
    const cookie = await signIn(h);

    const res = await put(h, cookie, '2026-03', entry);

    expect(res.status).toBe(200);
    expect(await res.json()).toEqual(entry);
    expect(await all(h, cookie)).toEqual({ '2026-03': entry });
  });

  it('keep every field optional, even all of them', async () => {
    const h = testApp();
    const cookie = await signIn(h);

    await put(h, cookie, '2026-03', { measures: {} });
    await put(h, cookie, '2026-04', { weight: 79, measures: { waist: 85 } });

    expect(await all(h, cookie)).toEqual({ '2026-03': { measures: {} }, '2026-04': { weight: 79, measures: { waist: 85 } } });
  });

  it('are replaced as a whole when saved again, so cleared values disappear', async () => {
    const h = testApp();
    const cookie = await signIn(h);
    await put(h, cookie, '2026-03', entry);

    await put(h, cookie, '2026-03', { weight: 81, measures: { chest: 101 } });

    expect(await all(h, cookie)).toEqual({ '2026-03': { weight: 81, measures: { chest: 101 } } });
  });

  it('belong to one User only', async () => {
    const h = testApp();
    await put(h, await signIn(h), '2026-03', entry);

    expect(await all(h, await asBob(h))).toEqual({});
  });

  it('need a signed-in User', async () => {
    const h = testApp();

    expect((await h.app.request('/api/months')).status).toBe(401);
    expect((await put(h, undefined, '2026-03', entry)).status).toBe(401);
  });

  it.each(['2026-13', '2026-00', '26-03', '2026-3', '2026-03-01', 'march', '1899-12', '2101-01'])(
    'reject the month key %s',
    async (month) => {
      const h = testApp();
      const cookie = await signIn(h);

      expect((await put(h, cookie, month, entry)).status).toBe(400);
      expect(await all(h, cookie)).toEqual({});
    },
  );

  it.each([
    ['weight below the range', { ...entry, weight: 19 }],
    ['weight above the range', { ...entry, weight: 501 }],
    ['height below the range', { ...entry, height: 49 }],
    ['height above the range', { ...entry, height: 261 }],
    ['body fat of zero', { ...entry, bodyFat: 0 }],
    ['body fat above the range', { ...entry, bodyFat: 76 }],
    ['a measure below the range', { ...entry, measures: { chest: 4 } }],
    ['a measure above the range', { ...entry, measures: { chest: 301 } }],
    ['a measure the app does not track', { ...entry, measures: { neck: 40 } }],
    ['a number sent as text', { ...entry, weight: '80' }],
    ['a null value', { ...entry, weight: null }],
    ['missing measures', { weight: 80 }],
    ['measures that are not an object', { weight: 80, measures: [100] }],
    ['a body that is not an object', 80],
  ])('reject %s and keep what was saved', async (_label, body) => {
    const h = testApp();
    const cookie = await signIn(h);
    await put(h, cookie, '2026-03', entry);

    const res = await put(h, cookie, '2026-03', body);

    expect(res.status).toBe(400);
    expect(await all(h, cookie)).toEqual({ '2026-03': entry });
  });
});
