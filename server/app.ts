import { serveStatic } from '@hono/node-server/serve-static';
import type Database from 'better-sqlite3';
import { Hono } from 'hono';
import { registerAuth, type IdentityProvider } from './auth.ts';
import { registerImport } from './import.ts';
import { registerMonths } from './months.ts';
import { registerProfile } from './profile.ts';
import { registerReadings } from './readings.ts';

interface Options {
  db: Database.Database;
  idp: IdentityProvider;
  /** The address browsers use, e.g. https://physcal.rabb.com.br */
  publicUrl: string;
  garmrClient: { clientId: string; clientSecret: string };
  garmrLogoutUrl: string;
  now?: () => number;
  /** Built SPA, relative to the working directory (the Node adapter requires a relative path). Omit in tests. */
  staticDir?: string;
}

export function createApp({ db, idp, publicUrl, garmrClient, garmrLogoutUrl, now = Date.now, staticDir }: Options) {
  const app = new Hono();

  app.get('/api/health', (c) => {
    try {
      db.prepare('SELECT 1').get();
      return c.json({ status: 'ok' });
    } catch {
      return c.json({ status: 'error' }, 503);
    }
  });
  registerAuth(app, { db, idp, publicUrl, garmrClient, garmrLogoutUrl, now });
  registerProfile(app, { db, now });
  registerReadings(app, { db, now });
  registerMonths(app, { db, now });
  registerImport(app, { db, now });
  app.all('/api/*', (c) => c.json({ error: 'not_found' }, 404));
  app.all('/auth/*', (c) => c.json({ error: 'not_found' }, 404)); // a mistyped sign-in URL must not look like a page that loaded

  if (staticDir) {
    app.use('*', serveStatic({ root: staticDir }));
    // Not a file: hand the SPA its entry page (no client-side router yet, so this is for future deep links).
    // A path with an extension is a missing asset and must stay a 404, not HTML.
    app.get('*', serveStatic({ root: staticDir, rewriteRequestPath: (p) => (/\.\w+$/.test(p) ? p : '/index.html') }));
  }

  return app;
}
