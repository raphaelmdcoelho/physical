import type { UserData } from './types';

/**
 * Local-only persistence of a User's data in this browser's localStorage. Accounts now live in Garmr;
 * this module goes away when Month Entries and Readings move to the server.
 */
const dataKey = (id: string) => `physcal:data:${id}`;

const read = <T>(key: string, fallback: T): T => {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
};
const write = (key: string, value: unknown) => localStorage.setItem(key, JSON.stringify(value));

export const loadData = (id: string): UserData => read<UserData>(dataKey(id), { months: {}, pressure: [] });
export const saveData = (id: string, data: UserData) => write(dataKey(id), data);
