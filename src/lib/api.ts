import type { Gender, User } from './types';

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

export const logout = () => fetch('/auth/logout', { method: 'POST' });
