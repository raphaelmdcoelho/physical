import type { User } from './types';

/** The signed-in User, or undefined when there is no session. */
export async function fetchMe(): Promise<User | undefined> {
  const res = await fetch('/api/me');
  if (res.status === 401) return undefined;
  if (!res.ok) throw new Error(`Could not load your account (error ${res.status}).`);
  const me = (await res.json()) as { id: number; name: string; email: string };
  // shortcut: Garmr supplies neither gender nor birthdate, so these are placeholders until the Profile form (#11).
  return { id: String(me.id), name: me.name, email: me.email, gender: 'male', birthdate: '' };
}

export const logout = () => fetch('/auth/logout', { method: 'POST' });
