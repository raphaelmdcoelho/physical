import type Database from 'better-sqlite3';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const MIGRATIONS_DIR = join(import.meta.dirname, 'migrations');

/** Applies NNNN_name.sql files above the database's `user_version`, each in its own transaction. */
export function migrate(db: Database.Database, dir = MIGRATIONS_DIR) {
  const applied = db.pragma('user_version', { simple: true }) as number;
  const files = readdirSync(dir)
    .filter((f) => /^\d+_.+\.sql$/.test(f))
    .map((f) => ({ file: f, version: Number.parseInt(f, 10) }))
    .sort((a, b) => a.version - b.version);

  const dup = files.find((f, i) => i > 0 && f.version === files[i - 1].version);
  if (dup) throw new Error(`Two migrations share number ${String(dup.version).padStart(4, '0')}`);

  for (const { file, version } of files) {
    if (version <= applied) continue;
    db.transaction(() => {
      db.exec(readFileSync(join(dir, file), 'utf8'));
      db.pragma(`user_version = ${version}`);
    })();
  }
}
