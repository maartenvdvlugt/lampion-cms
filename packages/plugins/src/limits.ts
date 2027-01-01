/** Counts what a plug-in does, and stops it in time. In `usage`, where nobody else can read or write. */
import { COLLECTIONS } from '@lampion-cms/core';
import type { Firestore } from 'firebase-admin/firestore';

export interface Limit {
  hour: number;
  day: number;
}
export interface Turn {
  /** True for the last one that fits, so an email can say that more may follow. */
  isLast: boolean;
}

/**
 * Takes one of the places of this hour and day, or gives back null when they are all used. Also
 * null when this event had its turn before, because Firebase can report one change twice.
 */
export function takeTurn(db: Firestore, name: string, event: string, limit: Limit, now = Date.now()): Promise<Turn | null> {
  const hour = Math.floor(now / 3_600_000);
  const day = Math.floor(hour / 24);
  const place = db.collection(COLLECTIONS.usage).doc(name);
  return db.runTransaction(async (transaction) => {
    const stored = (await transaction.get(place)).data() ?? {};
    const inHour = stored.hour === hour ? Number(stored.inHour) : 0;
    const inDay = stored.day === day ? Number(stored.inDay) : 0;
    const before = stored.day === day && Array.isArray(stored.events) ? (stored.events as unknown[]) : [];
    if (before.includes(event) || inHour >= limit.hour || inDay >= limit.day) return null;
    transaction.set(place, { hour, inHour: inHour + 1, day, inDay: inDay + 1, events: [...before, event] });
    return { isLast: inHour + 1 === limit.hour || inDay + 1 === limit.day };
  });
}
