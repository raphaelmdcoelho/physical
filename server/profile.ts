import type Database from 'better-sqlite3';
import type { Hono } from 'hono';
import { currentUser } from './auth.ts';
import { isPastDate } from './dates.ts';

export function registerProfile(app: Hono, { db, now }: { db: Database.Database; now: () => number }) {
  app.put('/api/profile', async (c) => {
    const user = currentUser(db, c, now);
    if (!user) return c.json({ error: 'unauthenticated' }, 401);

    const body: unknown = await c.req.json().catch(() => undefined);
    const { gender, birthdate } = (typeof body === 'object' && body !== null ? body : {}) as Record<string, unknown>;
    if ((gender !== 'male' && gender !== 'female') || !isPastDate(birthdate, now())) {
      return c.json({ error: 'invalid_profile' }, 400);
    }

    db.prepare('UPDATE users SET gender = ?, birthdate = ? WHERE id = ?').run(gender, birthdate, user.id);
    return c.json({ ...user, gender, birthdate });
  });
}
