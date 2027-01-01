/**
 * Says whether there is a newer version of Lampion. No screens in here.
 *
 * It reads one small public file, and compares by itself. So the file never hears which version
 * this is. It only holds two version numbers: every word and link is in the admin, so nobody who
 * changes that file can put a message or a link in front of an owner.
 */
import { isObject, isOlder, isVersion, VERSION } from '@lampion-cms/core';

/** Also in `connect-src` in the headers of the admin. */
export const ADDRESS = 'https://docs.lampion.dev/updates.json';
const KEY = 'lampion-updates';
const LATER = 'lampion-updates-later';
const DAY = 86_400_000;

export interface Updates {
  latest: string;
  /** The oldest version without a known security problem. */
  security: string;
}
export type News = 'none' | 'new' | 'security';

/** Null when it isn't exactly what it should be. */
export function parseUpdates(raw: unknown): Updates | null {
  if (!isObject(raw)) return null;
  const { latest, security } = raw;
  return isVersion(latest) && isVersion(security) && !isOlder(latest, security) ? { latest, security } : null;
}

export const newsFor = (version: string, { latest, security }: Updates): News =>
  isOlder(version, security) ? 'security' : isOlder(version, latest) ? 'new' : 'none';

type Store = Pick<Storage, 'getItem' | 'setItem'>;
const read = (store: Store, key: string): string | null => {
  try {
    return store.getItem(key);
  } catch {
    return null; // Switched off in this browser.
  }
};
const write = (store: Store, key: string, value: string): void => {
  try {
    store.setItem(key, value);
  } catch {
    // Then it looks again next time.
  }
};

/** At most once a day on each computer. Null when it can't find out. */
export async function lookForUpdates(store: Store, now: number, get: typeof fetch = fetch): Promise<Updates | null> {
  try {
    const kept: unknown = JSON.parse(read(store, KEY) ?? 'null');
    const updates = parseUpdates(kept);
    const at = isObject(kept) ? kept.at : undefined;
    if (updates && typeof at === 'number' && at <= now && now - at < DAY) return updates;
  } catch {
    // Not ours. Look again.
  }
  try {
    const answer = await get(ADDRESS, {
      credentials: 'omit',
      referrerPolicy: 'no-referrer',
      redirect: 'error',
      cache: 'no-cache',
      signal: AbortSignal.timeout(10_000),
    });
    const updates = answer.ok ? parseUpdates(await answer.json()) : null;
    if (updates) write(store, KEY, JSON.stringify({ ...updates, at: now }));
    return updates;
  } catch {
    return null;
  }
}

/** "Not now" holds until the next version. A security update can't be put away. */
export const isPutAway = (store: Store, { latest }: Updates): boolean => read(store, LATER) === latest;
export const putAway = (store: Store, { latest }: Updates): void => write(store, LATER, latest);

export { VERSION };
