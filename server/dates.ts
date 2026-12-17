const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * True for a real calendar date written YYYY-MM-DD, from 1900 up to today. One day of slack, because someone ahead
 * of UTC can pick a "today" that is still tomorrow in UTC.
 */
export function isPastDate(value: unknown, now: number): value is string {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const d = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === value && value >= '1900-01-01' && d.getTime() <= now + DAY_MS;
}
