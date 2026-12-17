import { serve } from '@hono/node-server';
import Database from 'better-sqlite3';
import { mkdirSync } from 'node:fs';
import type { Server } from 'node:http';
import { dirname } from 'node:path';
import { createApp } from './app.ts';
import { migrate } from './migrate.ts';

const dbPath = process.env.PHYSCAL_DB ?? './data/physcal.db';
mkdirSync(dirname(dbPath), { recursive: true });

const db = new Database(dbPath);
db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');
migrate(db);

const server = serve(
  { fetch: createApp({ db, staticDir: 'dist' }).fetch, port: Number(process.env.PORT ?? 3000), hostname: '0.0.0.0' },
  ({ port }) => console.log(`physcal listening on :${port}`),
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
