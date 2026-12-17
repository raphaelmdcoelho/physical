import type Database from 'better-sqlite3';
import { chmodSync, existsSync, mkdirSync, readdirSync, renameSync, rmSync } from 'node:fs';
import { join } from 'node:path';

const KEEP = 14;
const COPY = /^physcal-(\d{4}-\d{2}-\d{2})\.db$/; // only files named like this are ever pruned

const fileFor = (now: Date) => `physcal-${now.toISOString().slice(0, 10)}.db`; // one copy per UTC day

/** Writes today's copy (replacing an earlier one from the same day) and removes copies beyond the newest 14. */
export function backup(db: Database.Database, dir: string, now: Date) {
  mkdirSync(dir, { recursive: true });
  const target = join(dir, fileFor(now));
  const temp = `${target}.tmp`;
  rmSync(temp, { force: true });
  // shortcut: VACUUM INTO is synchronous, so requests wait while it runs; fine for a small personal database,
  // move it to a worker if the file ever reaches hundreds of MB.
  db.prepare('VACUUM INTO ?').run(temp); // a consistent snapshot, safe while the app is writing
  chmodSync(temp, 0o600); // emails and live session tokens: readable by the owner only
  renameSync(temp, target); // a crash mid-write never leaves a half copy under a real name

  // Pruning problems must not turn a good backup into a "failed" one.
  try {
    const copies = readdirSync(dir).filter((f) => COPY.test(f)).sort();
    for (const old of copies.slice(0, -KEEP)) rmSync(join(dir, old));
  } catch (err) {
    console.error('Backup made, but removing old copies failed', err);
  }
}

/** Makes the day's copy unless it exists already. Returns whether it made one. */
export function backupIfDue(db: Database.Database, dir: string, now: Date) {
  if (existsSync(join(dir, fileFor(now)))) return false;
  backup(db, dir, now);
  return true;
}
