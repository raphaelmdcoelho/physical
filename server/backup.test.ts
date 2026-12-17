import Database from 'better-sqlite3';
import { existsSync, mkdtempSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { backup, backupIfDue } from './backup.ts';
import { migrate } from './migrate.ts';

const day = (iso: string) => new Date(`${iso}T03:00:00Z`);
const folder = () => mkdtempSync(join(tmpdir(), 'physcal-backup-'));

function database() {
  const db = new Database(':memory:');
  migrate(db);
  db.prepare("INSERT INTO users (garmr_sub, email, name, created_at) VALUES ('s1', 'ana@example.com', 'Ana', 0)").run();
  return db;
}
const users = (file: string) => new Database(file, { readonly: true }).prepare('SELECT email FROM users').pluck().all();

describe('backup', () => {
  it('writes a dated copy that can be opened and read back, schema and data included', () => {
    const dir = folder();

    backup(database(), dir, day('2026-03-02'));

    expect(readdirSync(dir)).toEqual(['physcal-2026-03-02.db']);
    expect(users(join(dir, 'physcal-2026-03-02.db'))).toEqual(['ana@example.com']);
  });

  it('keeps the copy private to its owner: it holds emails and live session tokens', () => {
    const dir = folder();

    backup(database(), dir, day('2026-03-02'));

    expect(statSync(join(dir, 'physcal-2026-03-02.db')).mode & 0o777).toBe(0o600);
  });

  it('is a snapshot: later changes do not reach a copy that was already made', () => {
    const dir = folder();
    const db = database();
    backup(db, dir, day('2026-03-02'));

    db.prepare("INSERT INTO users (garmr_sub, email, name, created_at) VALUES ('s2', 'bob@example.com', 'Bob', 0)").run();

    expect(users(join(dir, 'physcal-2026-03-02.db'))).toEqual(['ana@example.com']);
  });

  it('replaces the copy when run again the same day, leaving no temporary files', () => {
    const dir = folder();
    const db = database();
    backup(db, dir, day('2026-03-02'));
    db.prepare("INSERT INTO users (garmr_sub, email, name, created_at) VALUES ('s2', 'bob@example.com', 'Bob', 0)").run();

    backup(db, dir, day('2026-03-02'));

    expect(readdirSync(dir)).toEqual(['physcal-2026-03-02.db']);
    expect(users(join(dir, 'physcal-2026-03-02.db'))).toEqual(['ana@example.com', 'bob@example.com']);
  });

  it('creates the folder when it does not exist yet', () => {
    const dir = join(folder(), 'not', 'there', 'yet');

    backup(database(), dir, day('2026-03-02'));

    expect(existsSync(join(dir, 'physcal-2026-03-02.db'))).toBe(true);
  });

  it('keeps the newest 14 copies and removes older ones', () => {
    const dir = folder();
    const db = database();
    for (let d = 1; d <= 20; d++) backup(db, dir, day(`2026-03-${String(d).padStart(2, '0')}`));

    const left = readdirSync(dir).sort();

    expect(left).toHaveLength(14);
    expect(left[0]).toBe('physcal-2026-03-07.db');
    expect(left.at(-1)).toBe('physcal-2026-03-20.db');
  });

  it('never touches files that are not its own copies', () => {
    const dir = folder();
    writeFileSync(join(dir, 'notes.txt'), 'keep me');
    writeFileSync(join(dir, 'physcal-2026-03-01.db.bak'), 'keep me too');
    const db = database();
    for (let d = 1; d <= 20; d++) backup(db, dir, day(`2026-03-${String(d).padStart(2, '0')}`));

    expect(readdirSync(dir)).toEqual(expect.arrayContaining(['notes.txt', 'physcal-2026-03-01.db.bak']));
  });
});

describe('backupIfDue', () => {
  it('makes the first copy of a day and skips the rest of that day', () => {
    const dir = folder();
    const db = database();

    expect(backupIfDue(db, dir, day('2026-03-02'))).toBe(true);
    expect(backupIfDue(db, dir, new Date('2026-03-02T23:00:00Z'))).toBe(false);
    expect(backupIfDue(db, dir, day('2026-03-03'))).toBe(true);
    expect(readdirSync(dir).sort()).toEqual(['physcal-2026-03-02.db', 'physcal-2026-03-03.db']);
  });
});
