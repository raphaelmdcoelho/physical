import { describe, expect, it } from 'vitest';
import { signIn, testApp, type Harness } from './test-support.ts';

const reading = { date: '2026-03-02', time: '08:30', systolic: 120, diastolic: 80, pulse: 62 };

const json = (cookie: string | undefined, body?: unknown, method = 'POST') => ({
  method,
  headers: { 'content-type': 'application/json', ...(cookie ? { cookie } : {}) },
  ...(body === undefined ? {} : { body: JSON.stringify(body) }),
});
const add = (h: Harness, cookie: string | undefined, body: unknown) => h.app.request('/api/readings', json(cookie, body));
const list = async (h: Harness, cookie: string) => (await h.app.request('/api/readings', { headers: { cookie } })).json();
const asBob = (h: Harness) => {
  h.idp.result = { sub: 'garmr-2', email: 'bob@example.com', name: 'Bob' };
  return signIn(h);
};

describe('Readings', () => {
  it('start empty', async () => {
    const h = testApp();

    expect(await list(h, await signIn(h))).toEqual([]);
  });

  it('are stored with a server-made id and listed back', async () => {
    const h = testApp();
    const cookie = await signIn(h);

    const res = await add(h, cookie, reading);

    expect(res.status).toBe(201);
    const created = await res.json();
    expect(created).toMatchObject(reading);
    expect(typeof created.id).toBe('string');
    expect(await list(h, cookie)).toEqual([created]);
  });

  it('keep the pulse optional', async () => {
    const h = testApp();
    const cookie = await signIn(h);

    const res = await add(h, cookie, { date: '2026-03-02', time: '08:30', systolic: 120, diastolic: 80 });

    expect(res.status).toBe(201);
    expect(await res.json()).not.toHaveProperty('pulse');
  });

  it('are listed oldest first', async () => {
    const h = testApp();
    const cookie = await signIn(h);
    await add(h, cookie, { ...reading, date: '2026-03-05', time: '07:00' });
    await add(h, cookie, { ...reading, date: '2026-03-02', time: '21:00' });
    await add(h, cookie, { ...reading, date: '2026-03-02', time: '08:00' });

    const got = await list(h, cookie);

    expect(got.map((r: { date: string; time: string }) => `${r.date} ${r.time}`)).toEqual([
      '2026-03-02 08:00',
      '2026-03-02 21:00',
      '2026-03-05 07:00',
    ]);
  });

  it('can be removed', async () => {
    const h = testApp();
    const cookie = await signIn(h);
    const { id } = await (await add(h, cookie, reading)).json();

    const res = await h.app.request(`/api/readings/${id}`, { method: 'DELETE', headers: { cookie } });

    expect(res.status).toBe(204);
    expect(await list(h, cookie)).toEqual([]);
  });

  it('belong to one User: another User neither sees nor removes them', async () => {
    const h = testApp();
    const ana = await signIn(h);
    const { id } = await (await add(h, ana, reading)).json();
    const bob = await asBob(h);

    expect(await list(h, bob)).toEqual([]);
    const res = await h.app.request(`/api/readings/${id}`, { method: 'DELETE', headers: { cookie: bob } });
    expect(res.status).toBe(404);
    expect(await list(h, ana)).toHaveLength(1);
  });

  it('answer 404 when removing one that does not exist', async () => {
    const h = testApp();
    const res = await h.app.request('/api/readings/nope', { method: 'DELETE', headers: { cookie: await signIn(h) } });

    expect(res.status).toBe(404);
  });

  it('need a signed-in User for every operation', async () => {
    const h = testApp();

    expect((await h.app.request('/api/readings')).status).toBe(401);
    expect((await add(h, undefined, reading)).status).toBe(401);
    expect((await h.app.request('/api/readings/x', { method: 'DELETE' })).status).toBe(401);
  });

  it.each([
    ['a missing date', { ...reading, date: undefined }],
    ['a date that does not exist', { ...reading, date: '2026-02-31' }],
    ['a date far in the future', { ...reading, date: '2031-01-01' }],
    ['a time without a leading zero', { ...reading, time: '8:30' }],
    ['a time past midnight', { ...reading, time: '24:00' }],
    ['systolic below the range', { ...reading, systolic: 49 }],
    ['systolic above the range', { ...reading, systolic: 261 }],
    ['diastolic below the range', { ...reading, diastolic: 29 }],
    ['diastolic above the range', { ...reading, diastolic: 161, systolic: 260 }],
    ['diastolic not below systolic', { ...reading, systolic: 90, diastolic: 90 }],
    ['a fractional value', { ...reading, systolic: 120.5 }],
    ['a number sent as text', { ...reading, systolic: '120' }],
    ['a pulse below the range', { ...reading, pulse: 19 }],
    ['a pulse above the range', { ...reading, pulse: 251 }],
    ['a body that is not an object', 120],
  ])('reject %s and store nothing', async (_label, body) => {
    const h = testApp();
    const cookie = await signIn(h);

    const res = await add(h, cookie, body);

    expect(res.status).toBe(400);
    expect(await list(h, cookie)).toEqual([]);
  });
});
