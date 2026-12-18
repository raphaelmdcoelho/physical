import type Database from 'better-sqlite3';
import type { Hono } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import { currentUser } from './auth.ts';
import { isMonthKey, parseEntry } from './months.ts';
import { parseReading } from './readings.ts';

const MAX_BYTES = 2 * 1024 * 1024; // years of daily readings are well under this

// Tracked by the first version of the old site, dropped later; months that were never saved again still carry them.
const LEGACY_MEASURES = ['neck', 'rShoulder', 'lShoulder'];

type Entry = NonNullable<ReturnType<typeof parseEntry>>;
type Reading = NonNullable<ReturnType<typeof parseReading>>;

/** The same entry without the legacy Measures; `onDrop` is called once for each one removed. */
function withoutLegacy(entry: unknown, onDrop: () => void): unknown {
  const measures = (entry as { measures?: unknown } | null)?.measures;
  if (typeof entry !== 'object' || entry === null || typeof measures !== 'object' || measures === null || Array.isArray(measures)) return entry;
  const kept = Object.entries(measures).filter(([k]) => {
    const legacy = LEGACY_MEASURES.includes(k);
    if (legacy) onDrop();
    return !legacy;
  });
  return { ...entry, measures: Object.fromEntries(kept) };
}

/** The export file written by the old site (version 1), checked whole before anything is stored. */
function parseFile(body: unknown, now: number): { months: [string, Entry][]; readings: [string, Reading][]; ignored: number } | { detail: string } {
  if (typeof body !== 'object' || body === null || Array.isArray(body)) return { detail: 'The file is not a Physcal export.' };
  const { app, version, months, pressure } = body as Record<string, unknown>;
  if (app !== 'physcal' || version !== 1) return { detail: 'The file is not a Physcal export this version can read (format 1).' };
  if (typeof months !== 'object' || months === null || Array.isArray(months) || !Array.isArray(pressure)) {
    return { detail: 'The file is missing its months or pressure list.' };
  }

  const parsedMonths: [string, Entry][] = [];
  let ignored = 0;
  for (const [key, value] of Object.entries(months)) {
    const entry = isMonthKey(key) ? parseEntry(withoutLegacy(value, () => ignored++)) : undefined;
    if (!entry) return { detail: `Month ${key} has values this version does not accept.` };
    parsedMonths.push([key, entry]);
  }

  const parsedReadings: [string, Reading][] = [];
  for (const [i, value] of pressure.entries()) {
    const id = (value as { id?: unknown } | null)?.id;
    const reading = typeof id === 'string' && id.length >= 1 && id.length <= 64 ? parseReading(value, now) : undefined;
    if (!reading) return { detail: `Reading number ${i + 1} has values this version does not accept.` };
    parsedReadings.push([id as string, reading]);
  }
  return { months: parsedMonths, readings: parsedReadings, ignored };
}

export function registerImport(app: Hono, { db, now }: { db: Database.Database; now: () => number }) {
  app.post('/api/import', bodyLimit({ maxSize: MAX_BYTES, onError: (c) => c.json({ error: 'too_large' }, 413) }), async (c) => {
    const user = currentUser(db, c, now);
    if (!user) return c.json({ error: 'unauthenticated' }, 401);

    const body: unknown = await c.req.json().catch(() => undefined);
    const parsed = body === undefined ? { detail: 'The file is not valid JSON.' } : parseFile(body, now());
    if ('detail' in parsed) return c.json({ error: 'invalid_file', detail: parsed.detail }, 400);

    // Prepared per request, not at startup, so registering the route needs no tables yet.
    const insertMonth = db.prepare(
      `INSERT INTO month_entries (user_id, month, weight, height, body_fat, measures) VALUES (?, ?, ?, ?, ?, ?)
       ON CONFLICT (user_id, month) DO NOTHING`,
    );
    const insertReading = db.prepare(
      'INSERT OR IGNORE INTO readings (user_id, id, date, time, systolic, diastolic, pulse) VALUES (?, ?, ?, ?, ?, ?, ?)',
    );

    // Existing data always wins: a month or Reading already here is skipped, so importing twice changes nothing.
    const counts = db.transaction(() => {
      let months = 0;
      let readings = 0;
      for (const [key, e] of parsed.months) {
        months += insertMonth.run(user.id, key, e.weight ?? null, e.height ?? null, e.bodyFat ?? null, JSON.stringify(e.measures)).changes;
      }
      for (const [id, r] of parsed.readings) {
        readings += insertReading.run(user.id, id, r.date, r.time, r.systolic, r.diastolic, r.pulse ?? null).changes;
      }
      return { months, readings };
    })();

    return c.json({
      months: { added: counts.months, skipped: parsed.months.length - counts.months },
      readings: { added: counts.readings, skipped: parsed.readings.length - counts.readings },
      ignoredMeasures: parsed.ignored,
    });
  });
}
