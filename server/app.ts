import { serveStatic } from '@hono/node-server/serve-static';
import type Database from 'better-sqlite3';
import { Hono } from 'hono';

interface Options {
  db: Database.Database;
  /** Built SPA, relative to the working directory (the Node adapter requires a relative path). Omit in tests. */
  staticDir?: string;
}

export function createApp({ db, staticDir }: Options) {
  const app = new Hono();

  app.get('/api/health', (c) => {
    try {
      db.prepare('SELECT 1').get();
      return c.json({ status: 'ok' });
    } catch {
      return c.json({ status: 'error' }, 503);
    }
  });
  app.all('/api/*', (c) => c.json({ error: 'not_found' }, 404));

  if (staticDir) {
    app.use('*', serveStatic({ root: staticDir }));
    // Not a file: hand the SPA its entry page (no client-side router yet, so this is for future deep links).
    // A path with an extension is a missing asset and must stay a 404, not HTML.
    app.get('*', serveStatic({ root: staticDir, rewriteRequestPath: (p) => (/\.\w+$/.test(p) ? p : '/index.html') }));
  }

  return app;
}
