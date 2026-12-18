import { serve } from '@hono/node-server';
import Database from 'better-sqlite3';
import { mkdirSync } from 'node:fs';
import type { Server } from 'node:http';
import { dirname } from 'node:path';
import { createApp } from './app.ts';
import { backupIfDue } from './backup.ts';
import { createGarmr } from './garmr.ts';
import { migrate } from './migrate.ts';

const required = ['PHYSCAL_PUBLIC_URL', 'GARMR_ISSUER', 'GARMR_CLIENT_ID', 'GARMR_CLIENT_SECRET'] as const;
const missing = required.filter((k) => !process.env[k]);
if (missing.length) {
  console.error(`Missing settings: ${missing.join(', ')}. See .env.example.`);
  process.exit(1);
}
const publicUrl = process.env.PHYSCAL_PUBLIC_URL!;

const dbPath = process.env.PHYSCAL_DB ?? './data/physcal.db';
mkdirSync(dirname(dbPath), { recursive: true });

const db = new Database(dbPath);
db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');
migrate(db);

// One copy a day: checked hourly, so it is made soon after UTC midnight, or at startup if that was missed.
const backupDir = process.env.PHYSCAL_BACKUP_DIR;
if (backupDir) {
  const run = () => {
    try {
      if (backupIfDue(db, backupDir, new Date())) console.log(`Backup made in ${backupDir}`);
    } catch (err) {
      console.error(`Backup failed. Is ${backupDir} writable by the app (uid 1000)? See docs/backup.md.`, err);
    }
  };
  run();
  setInterval(run, 60 * 60 * 1000).unref();
} else {
  console.warn('PHYSCAL_BACKUP_DIR is not set: no backups will be made');
}

const app = createApp({
  db,
  publicUrl,
  garmrClient: { clientId: process.env.GARMR_CLIENT_ID!, clientSecret: process.env.GARMR_CLIENT_SECRET! },
  garmrLogoutUrl: new URL('/logout', process.env.GARMR_ISSUER!).href,
  staticDir: 'dist',
  idp: createGarmr({
    issuer: process.env.GARMR_ISSUER!,
    clientId: process.env.GARMR_CLIENT_ID!,
    clientSecret: process.env.GARMR_CLIENT_SECRET!,
    publicUrl,
  }),
});

const server = serve({ fetch: app.fetch, port: Number(process.env.PORT ?? 3000), hostname: '0.0.0.0' }, ({ port }) =>
  console.log(`physcal listening on :${port}`),
);

// `docker stop` sends SIGTERM, Ctrl-C sends SIGINT: stop accepting requests, drop idle keep-alive
// connections so close() can finish, then close the database cleanly.
const shutdown = () => {
  server.close(() => { db.close(); process.exit(0); });
  (server as Server).closeIdleConnections(); // serve() is typed as a union; without TLS options it is a plain http.Server
  setTimeout(() => process.exit(1), 8000).unref(); // stuck request: leave before Docker's SIGKILL at 10s
};
process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);
