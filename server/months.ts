import type Database from 'better-sqlite3';
import type { Hono } from 'hono';
import { currentUser } from './auth.ts';

// Kept in step with MEASURES in src/lib/types.ts by a test: the Docker image has no src/ to import from.
export const MEASURES = ['chest', 'waist', 'hips', 'rArm', 'lArm', 'rForearm', 'lForearm', 'rThigh', 'lThigh', 'rCalf', 'lCalf'];

interface Row {
  month: string;
  weight: number | null;
  height: number | null;
  body_fat: number | null;
  measures: string;
}

const toEntry = (r: Row) => ({
  ...(r.weight !== null && { weight: r.weight }),
  ...(r.height !== null && { height: r.height }),
  ...(r.body_fat !== null && { bodyFat: r.body_fat }),
  measures: JSON.parse(r.measures) as Record<string, number>,
});

const inRange = (v: unknown, min: number, max: number): v is number => typeof v === 'number' && v >= min && v <= max;
const optional = (v: unknown, min: number, max: number) => v === undefined || inRange(v, min, max);

/** Returns the entry to store, or undefined when anything in the body is off. Ranges are generous: they catch typos, not outliers. */
export function parseEntry(body: unknown) {
  if (typeof body !== 'object' || body === null) return undefined;
  const { weight, height, bodyFat, measures } = body as Record<string, unknown>;
  if (!optional(weight, 20, 500) || !optional(height, 50, 260) || !optional(bodyFat, 1, 75)) return undefined; // kg, cm, %
  if (typeof measures !== 'object' || measures === null || Array.isArray(measures)) return undefined;
  for (const [key, value] of Object.entries(measures)) {
    if (!MEASURES.includes(key) || !inRange(value, 5, 300)) return undefined; // cm
  }
  return { weight, height, bodyFat, measures } as { weight?: number; height?: number; bodyFat?: number; measures: Record<string, number> };
}

export const isMonthKey = (month: string) => /^(19|20)\d{2}-(0[1-9]|1[0-2])$/.test(month);

export function registerMonths(app: Hono, { db, now }: { db: Database.Database; now: () => number }) {
  app.get('/api/months', (c) => {
    const user = currentUser(db, c, now);
    if (!user) return c.json({ error: 'unauthenticated' }, 401);
    const rows = db.prepare('SELECT month, weight, height, body_fat, measures FROM month_entries WHERE user_id = ?').all(user.id) as Row[];
    return c.json(Object.fromEntries(rows.map((r) => [r.month, toEntry(r)])));
  });

  app.put('/api/months/:month', async (c) => {
    const user = currentUser(db, c, now);
    if (!user) return c.json({ error: 'unauthenticated' }, 401);

    const month = c.req.param('month');
    const entry = parseEntry(await c.req.json().catch(() => undefined));
    if (!isMonthKey(month) || !entry) return c.json({ error: 'invalid_entry' }, 400);

    db.prepare(
      `INSERT INTO month_entries (user_id, month, weight, height, body_fat, measures) VALUES (?, ?, ?, ?, ?, ?)
       ON CONFLICT (user_id, month) DO UPDATE SET weight = excluded.weight, height = excluded.height,
         body_fat = excluded.body_fat, measures = excluded.measures`,
    ).run(user.id, month, entry.weight ?? null, entry.height ?? null, entry.bodyFat ?? null, JSON.stringify(entry.measures));
    return c.json(toEntry({ month, weight: entry.weight ?? null, height: entry.height ?? null, body_fat: entry.bodyFat ?? null, measures: JSON.stringify(entry.measures) }));
  });
}
