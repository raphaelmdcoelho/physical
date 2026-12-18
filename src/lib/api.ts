import type { Gender, MonthEntry, PressureReading, User } from './types';

/** The signed-in User as the server knows them; gender and birthdate are null until the Profile form is done. */
export type Me = Omit<User, 'id' | 'gender' | 'birthdate'> & { id: number; gender: Gender | null; birthdate: string | null };

export const hasProfile = (me: Me): me is Me & { gender: Gender; birthdate: string } => me.gender !== null && me.birthdate !== null;
export const toUser = (me: Me & { gender: Gender; birthdate: string }): User => ({ ...me, id: String(me.id) });

/** The signed-in User, or undefined when there is no session. */
export async function fetchMe(): Promise<Me | undefined> {
  const res = await fetch('/api/me');
  if (res.status === 401) return undefined;
  if (!res.ok) throw new Error(`Could not load your account (error ${res.status}).`);
  return (await res.json()) as Me;
}

export async function saveProfile(profile: { gender: Gender; birthdate: string }): Promise<Me> {
  const res = await fetch('/api/profile', {
    method: 'PUT',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(profile),
  });
  if (!res.ok) throw new Error(res.status === 400 ? 'Please check the gender and birth date.' : `Could not save your profile (error ${res.status}).`);
  return (await res.json()) as Me;
}

/** Ends the Physcal session; returns where to send the browser next (Garmr's logout, which ends the Garmr session too). */
export async function logout(): Promise<string> {
  const res = await fetch('/auth/logout', { method: 'POST' });
  if (!res.ok) throw new Error(`Could not log out (error ${res.status}).`);
  return ((await res.json()) as { redirect: string }).redirect;
}

export type NewReading = Omit<PressureReading, 'id'>;

const failed = (what: string, res: Response) => new Error(`Could not ${what} (error ${res.status}).`);

export async function listReadings(): Promise<PressureReading[]> {
  const res = await fetch('/api/readings');
  if (!res.ok) throw failed('load your readings', res);
  return (await res.json()) as PressureReading[];
}

export async function createReading(reading: NewReading): Promise<PressureReading> {
  const res = await fetch('/api/readings', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(reading) });
  if (!res.ok) throw res.status === 400 ? new Error('The server did not accept these values.') : failed('save the reading', res);
  return (await res.json()) as PressureReading;
}

/** 404 counts as removed: it was already gone. */
export async function deleteReading(id: string): Promise<void> {
  const res = await fetch(`/api/readings/${encodeURIComponent(id)}`, { method: 'DELETE' });
  if (!res.ok && res.status !== 404) throw failed('delete the reading', res);
}

/** Every Month Entry of the signed-in User, keyed by YYYY-MM. */
export async function listMonths(): Promise<Record<string, MonthEntry>> {
  const res = await fetch('/api/months');
  if (!res.ok) throw failed('load your measures', res);
  return (await res.json()) as Record<string, MonthEntry>;
}

export async function saveMonth(key: string, entry: MonthEntry): Promise<MonthEntry> {
  const res = await fetch(`/api/months/${key}`, { method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify(entry) });
  if (!res.ok) {
    throw res.status === 400
      ? new Error('Some values are out of range (weight 20–500 kg, height 50–260 cm, body fat 1–75 %, measures 5–300 cm).')
      : failed('save your measures', res);
  }
  return (await res.json()) as MonthEntry;
}

export interface ImportResult {
  months: { added: number; skipped: number };
  readings: { added: number; skipped: number };
  /** Neck and shoulder values from the old site, which the app no longer tracks. */
  ignoredMeasures: number;
}

/** Sends an export file from the old site as it is; the server checks all of it before storing any of it. */
export async function importFile(text: string): Promise<ImportResult> {
  const res = await fetch('/api/import', { method: 'POST', headers: { 'content-type': 'application/json' }, body: text });
  if (res.ok) return (await res.json()) as ImportResult;
  if (res.status === 413) throw new Error('The file is too large to import.');
  const detail = res.status === 400 ? ((await res.json().catch(() => ({}))) as { detail?: string }).detail : undefined;
  throw new Error(detail ? `Nothing was imported. ${detail}` : failed('import the file', res).message);
}
