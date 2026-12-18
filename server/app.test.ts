import Database from 'better-sqlite3';
import { describe, expect, it } from 'vitest';
import { createApp } from './app.ts';
import { fakeIdp, GARMR_CLIENT } from './test-support.ts';

const appFor = (db: Database.Database) => createApp({ db, idp: fakeIdp(), publicUrl: 'http://physcal.test', garmrClient: GARMR_CLIENT, garmrLogoutUrl: 'https://garmr.test/logout' });

describe('API', () => {
  it('reports healthy while the database answers', async () => {
    const app = appFor(new Database(':memory:'));

    const res = await app.request('/api/health');

    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ status: 'ok' });
  });

  it('reports unhealthy when the database is unreachable', async () => {
    const db = new Database(':memory:');
    db.close();

    const res = await appFor(db).request('/api/health');

    expect(res.status).toBe(503);
    expect(await res.json()).toEqual({ status: 'error' });
  });

  it('answers unknown API paths with a JSON 404, not the web page', async () => {
    const res = await appFor(new Database(':memory:')).request('/api/nope');

    expect(res.status).toBe(404);
    expect(await res.json()).toEqual({ error: 'not_found' });
  });

  it('answers the bare /api path with a JSON 404 too', async () => {
    const res = await appFor(new Database(':memory:')).request('/api');

    expect(res.status).toBe(404);
    expect(await res.json()).toEqual({ error: 'not_found' });
  });
});
