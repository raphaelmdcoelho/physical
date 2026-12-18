import { randomUUID } from 'node:crypto';
import type Database from 'better-sqlite3';
import type { Hono } from 'hono';
import { currentUser } from './auth.ts';
import { isPastDate } from './dates.ts';

interface Row {
  id: string;
  date: string;
  time: string;
  systolic: number;
  diastolic: number;
  pulse: number | null;
}

const toReading = ({ pulse, ...r }: Row) => (pulse === null ? r : { ...r, pulse });
const isInt = (v: unknown, min: number, max: number): v is number => Number.isInteger(v) && (v as number) >= min && (v as number) <= max;

/** The Reading to store, or undefined when anything in the body is off. Same ranges as the form. */
export function parseReading(body: unknown, now: number) {
  const { date, time, systolic, diastolic, pulse } = (typeof body === 'object' && body !== null ? body : {}) as Record<string, unknown>;
  const valid =
    isPastDate(date, now) &&
    typeof time === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(time) &&
    isInt(systolic, 50, 260) &&
    isInt(diastolic, 30, 160) &&
    diastolic < systolic &&
    (pulse === undefined || isInt(pulse, 20, 250));
  return valid ? { date, time, systolic, diastolic, ...(pulse !== undefined && { pulse }) } as Omit<Row, 'id' | 'pulse'> & { pulse?: number } : undefined;
}

export function registerReadings(app: Hono, { db, now }: { db: Database.Database; now: () => number }) {
  app.get('/api/readings', (c) => {
    const user = currentUser(db, c, now);
    if (!user) return c.json({ error: 'unauthenticated' }, 401);
    const rows = db
      .prepare('SELECT id, date, time, systolic, diastolic, pulse FROM readings WHERE user_id = ? ORDER BY date, time, id')
      .all(user.id) as Row[];
    return c.json(rows.map(toReading));
  });

  app.post('/api/readings', async (c) => {
    const user = currentUser(db, c, now);
    if (!user) return c.json({ error: 'unauthenticated' }, 401);

    const reading = parseReading(await c.req.json().catch(() => undefined), now());
    if (!reading) return c.json({ error: 'invalid_reading' }, 400);

    const row: Row = { id: randomUUID(), ...reading, pulse: reading.pulse ?? null };
    db.prepare('INSERT INTO readings (user_id, id, date, time, systolic, diastolic, pulse) VALUES (?, ?, ?, ?, ?, ?, ?)').run(
      user.id, row.id, row.date, row.time, row.systolic, row.diastolic, row.pulse,
    );
    return c.json(toReading(row), 201);
  });

  app.delete('/api/readings/:id', (c) => {
    const user = currentUser(db, c, now);
    if (!user) return c.json({ error: 'unauthenticated' }, 401);
    const { changes } = db.prepare('DELETE FROM readings WHERE user_id = ? AND id = ?').run(user.id, c.req.param('id'));
    return changes ? c.body(null, 204) : c.json({ error: 'not_found' }, 404);
  });
}
