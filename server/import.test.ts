import { describe, expect, it } from 'vitest';
import { signIn, testApp, type Harness } from './test-support.ts';

const file = {
  app: 'physcal',
  version: 1,
  exportedAt: '2026-04-01T10:00:00.000Z',
  months: {
    '2026-02': { weight: 81, height: 180, bodyFat: 19, measures: { chest: 99, waist: 86 } },
    '2026-03': { weight: 80, measures: { chest: 100 } },
  },
  pressure: [
    { id: 'old-1', date: '2026-03-02', time: '08:30', systolic: 120, diastolic: 80, pulse: 62 },
    { id: 'old-2', date: '2026-03-03', time: '21:10', systolic: 130, diastolic: 85 },
  ],
};

const send = (h: Harness, cookie: string | undefined, body: unknown) =>
  h.app.request('/api/import', {
    method: 'POST',
    headers: { 'content-type': 'application/json', ...(cookie ? { cookie } : {}) },
    body: typeof body === 'string' ? body : JSON.stringify(body),
  });
const months = async (h: Harness, cookie: string) => (await h.app.request('/api/months', { headers: { cookie } })).json();
const readings = async (h: Harness, cookie: string) => (await h.app.request('/api/readings', { headers: { cookie } })).json();
const asBob = (h: Harness) => {
  h.idp.result = { sub: 'garmr-2', email: 'bob@example.com', name: 'Bob' };
  return signIn(h);
};

describe('importing an exported file', () => {
  it('brings in the Month Entries and Readings, keeping the Readings ids', async () => {
    const h = testApp();
    const cookie = await signIn(h);

    const res = await send(h, cookie, file);

    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ months: { added: 2, skipped: 0 }, readings: { added: 2, skipped: 0 }, ignoredMeasures: 0 });
    expect(await months(h, cookie)).toEqual(file.months);
    expect(await readings(h, cookie)).toEqual(file.pressure);
  });

  it('leaves the data unchanged when the same file is imported again', async () => {
    const h = testApp();
    const cookie = await signIn(h);
    await send(h, cookie, file);

    const again = await send(h, cookie, file);

    expect(await again.json()).toEqual({ months: { added: 0, skipped: 2 }, readings: { added: 0, skipped: 2 }, ignoredMeasures: 0 });
    expect(await months(h, cookie)).toEqual(file.months);
    expect(await readings(h, cookie)).toHaveLength(2);
  });

  it('never overwrites a month the User already filled in on the new site', async () => {
    const h = testApp();
    const cookie = await signIn(h);
    await h.app.request('/api/months/2026-03', {
      method: 'PUT',
      headers: { 'content-type': 'application/json', cookie },
      body: JSON.stringify({ weight: 70, measures: {} }),
    });

    const res = await send(h, cookie, file);

    expect(await res.json()).toMatchObject({ months: { added: 1, skipped: 1 } });
    expect((await months(h, cookie))['2026-03']).toEqual({ weight: 70, measures: {} });
  });

  it('leaves out the neck and shoulder values the app stopped tracking, and says so', async () => {
    const h = testApp();
    const cookie = await signIn(h);
    const old = {
      ...file,
      months: { '2025-06': { weight: 83, measures: { chest: 98, neck: 39, rShoulder: 120, lShoulder: 119 } } },
      pressure: [],
    };

    const res = await send(h, cookie, old);

    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ months: { added: 1, skipped: 0 }, ignoredMeasures: 3 });
    expect(await months(h, cookie)).toEqual({ '2025-06': { weight: 83, measures: { chest: 98 } } });
  });

  it('reports no ignored values for a file that has none', async () => {
    const h = testApp();

    expect(await (await send(h, await signIn(h), file)).json()).toMatchObject({ ignoredMeasures: 0 });
  });

  it('accepts a file with nothing in it', async () => {
    const h = testApp();

    const res = await send(h, await signIn(h), { app: 'physcal', version: 1, months: {}, pressure: [] });

    expect(await res.json()).toEqual({ months: { added: 0, skipped: 0 }, readings: { added: 0, skipped: 0 }, ignoredMeasures: 0 });
  });

  it('keeps each User’s data apart, even when two files share Reading ids', async () => {
    const h = testApp();
    const ana = await signIn(h);
    await send(h, ana, file);
    const bob = await asBob(h);

    await send(h, bob, { ...file, months: {}, pressure: [file.pressure[0]] });

    expect(await readings(h, bob)).toEqual([file.pressure[0]]);
    expect(await readings(h, ana)).toHaveLength(2);
    expect(await months(h, bob)).toEqual({});
  });

  it('needs a signed-in User', async () => {
    expect((await send(testApp(), undefined, file)).status).toBe(401);
  });

  it('refuses a body that is too large', async () => {
    const h = testApp();
    const big = { ...file, pressure: Array.from({ length: 40_000 }, (_, i) => ({ ...file.pressure[0], id: `r${i}` })) };

    const res = await send(h, await signIn(h), big);

    expect(res.status).toBe(413);
  });

  it.each([
    ['not JSON', 'definitely not json'],
    ['not an object', [1, 2, 3]],
    ['a file from another app', { ...file, app: 'other' }],
    ['a newer format than this server knows', { ...file, version: 2 }],
    ['no months', { ...file, months: undefined }],
    ['no pressure list', { ...file, pressure: undefined }],
    ['months as a list', { ...file, months: [] }],
    ['a month key that is not a month', { ...file, months: { '2026-13': file.months['2026-03'] } }],
    ['a Month Entry with a Measure that never existed', { ...file, months: { '2026-03': { measures: { ankle: 22 } } } }],
    ['a Month Entry out of range', { ...file, months: { '2026-03': { weight: 5, measures: {} } } }],
    ['a Reading without an id', { ...file, pressure: [{ ...file.pressure[0], id: undefined }] }],
    ['a Reading id that is not text', { ...file, pressure: [{ ...file.pressure[0], id: 7 }] }],
    ['a Reading id that is far too long', { ...file, pressure: [{ ...file.pressure[0], id: 'x'.repeat(65) }] }],
    ['a Reading out of range', { ...file, pressure: [{ ...file.pressure[0], systolic: 400 }] }],
    ['a Reading with an impossible date', { ...file, pressure: [{ ...file.pressure[0], date: '2026-02-31' }] }],
  ])('refuses a file with %s and stores nothing, even from its good parts', async (_label, body) => {
    const h = testApp();
    const cookie = await signIn(h);

    const res = await send(h, cookie, body);

    expect(res.status).toBe(400);
    expect(await months(h, cookie)).toEqual({});
    expect(await readings(h, cookie)).toEqual([]);
  });

  it('says which item it could not accept', async () => {
    const h = testApp();

    const res = await send(h, await signIn(h), { ...file, months: { '2026-03': { weight: 5, measures: {} } } });

    expect((await res.json()).detail).toMatch(/2026-03/);
  });
});
