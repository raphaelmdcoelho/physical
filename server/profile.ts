import type Database from 'better-sqlite3';
import type { Hono } from 'hono';
import { currentUser } from './auth.ts';

const DAY_MS = 24 * 60 * 60 * 1000; // slack: someone ahead of UTC can pick a "today" that is still tomorrow in UTC

/** True for a real calendar date written YYYY-MM-DD, between 1900 and `today`. */
function isPastDate(value: unknown, today: Date): value is string {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const d = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === value && value >= '1900-01-01' && d <= today;
}

export function registerProfile(app: Hono, { db, now }: { db: Database.Database; now: () => number }) {
  app.put('/api/profile', async (c) => {
    const user = currentUser(db, c, now);
    if (!user) return c.json({ error: 'unauthenticated' }, 401);

    const body: unknown = await c.req.json().catch(() => undefined);
    const { gender, birthdate } = (typeof body === 'object' && body !== null ? body : {}) as Record<string, unknown>;
    if ((gender !== 'male' && gender !== 'female') || !isPastDate(birthdate, new Date(now() + DAY_MS))) {
      return c.json({ error: 'invalid_profile' }, 400);
    }

    db.prepare('UPDATE users SET gender = ?, birthdate = ? WHERE id = ?').run(gender, birthdate, user.id);
    return c.json({ ...user, gender, birthdate });
  });
}
