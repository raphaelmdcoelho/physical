import Database from 'better-sqlite3';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { migrate } from './migrate.ts';

const migrationsDir = (files: Record<string, string>) => {
  const dir = mkdtempSync(join(tmpdir(), 'physcal-migrations-'));
  mkdirSync(dir, { recursive: true });
  for (const [name, sql] of Object.entries(files)) writeFileSync(join(dir, name), sql);
  return dir;
};

const tables = (db: Database.Database) =>
  db.prepare("SELECT name FROM sqlite_master WHERE type = 'table' ORDER BY name").pluck().all();

describe('migrate', () => {
  it('applies migration files in filename order', () => {
    const db = new Database(':memory:');
    const dir = migrationsDir({
      '0002_add_b.sql': 'CREATE TABLE b (a_id INTEGER REFERENCES a(id));',
      '0001_add_a.sql': 'CREATE TABLE a (id INTEGER PRIMARY KEY);',
    });

    migrate(db, dir);

    expect(tables(db)).toEqual(['a', 'b']);
  });

  it('applies each migration once, so running again changes nothing', () => {
    const db = new Database(':memory:');
    const dir = migrationsDir({ '0001_add_a.sql': 'CREATE TABLE a (id INTEGER PRIMARY KEY);' });

    migrate(db, dir);
    expect(() => migrate(db, dir)).not.toThrow();
  });

  it('applies only migrations added since the last run', () => {
    const db = new Database(':memory:');
    const dir = migrationsDir({ '0001_add_a.sql': 'CREATE TABLE a (id INTEGER PRIMARY KEY);' });
    migrate(db, dir);
    writeFileSync(join(dir, '0002_add_b.sql'), 'CREATE TABLE b (id INTEGER PRIMARY KEY);');

    migrate(db, dir);

    expect(tables(db)).toEqual(['a', 'b']);
  });

  it('rolls back a failing migration and stops, leaving earlier ones applied', () => {
    const db = new Database(':memory:');
    const dir = migrationsDir({
      '0001_add_a.sql': 'CREATE TABLE a (id INTEGER PRIMARY KEY);',
      '0002_broken.sql': 'CREATE TABLE half (id INTEGER); THIS IS NOT SQL;',
      '0003_add_c.sql': 'CREATE TABLE c (id INTEGER PRIMARY KEY);',
    });

    expect(() => migrate(db, dir)).toThrow();

    expect(tables(db)).toEqual(['a']);
  });

  it('refuses two migrations that share a number', () => {
    const db = new Database(':memory:');
    const dir = migrationsDir({
      '0002_a.sql': 'CREATE TABLE a (id INTEGER PRIMARY KEY);',
      '0002_b.sql': 'CREATE TABLE b (id INTEGER PRIMARY KEY);',
    });

    expect(() => migrate(db, dir)).toThrow(/0002/);
    expect(tables(db)).toEqual([]);
  });

  it('applies the real migrations shipped with the server', () => {
    expect(() => migrate(new Database(':memory:'))).not.toThrow();
  });
});
