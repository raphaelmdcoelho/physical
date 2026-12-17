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

    const body: unknown = await c.req.json().catch(() => undefined);
    const { date, time, systolic, diastolic, pulse } = (typeof body === 'object' && body !== null ? body : {}) as Record<string, unknown>;
    // Same ranges as the form, so what the form accepts is what the server accepts.
    const valid =
      isPastDate(date, now()) &&
      typeof time === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(time) &&
      isInt(systolic, 50, 260) &&
      isInt(diastolic, 30, 160) &&
      diastolic < systolic &&
      (pulse === undefined || isInt(pulse, 20, 250));
    if (!valid) return c.json({ error: 'invalid_reading' }, 400);

    const row: Row = { id: randomUUID(), date, time, systolic, diastolic, pulse: (pulse as number | undefined) ?? null };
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
