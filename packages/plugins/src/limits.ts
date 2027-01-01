/** Counts what a plug-in does, and stops it in time. In `usage`, where nobody else can read or write. */
import { createHash } from 'node:crypto';
import { COLLECTIONS, isObject } from '@lampion-cms/core';
import type { Firestore } from 'firebase-admin/firestore';

export interface Limit {
  hour: number;
  day: number;
  /** How many in an hour for the same person. */
  each?: number;
  /**
   * From how many in a day it counts as full, when that is before `day`. What was already accepted
   * then still goes out.
   */
  fullFrom?: number;
}
export interface Turn {
  /** When there is room again, from the last one that fits. Otherwise null. */
  fullUntil: number | null;
}

const HOUR = 3_600_000;
/**
 * Takes one of the places of this hour and day, or gives back null when they are all used. Also
 * null when this event had its turn before, because Firebase can report one change twice.
 */
export function takeTurn(
  db: Firestore,
  name: string,
  event: string,
  limit: Limit,
  { person = '', now = Date.now() }: { person?: string; now?: number } = {},
): Promise<Turn | null> {
  const hour = Math.floor(now / HOUR);
  const day = Math.floor(hour / 24);
  // No addresses in the database that nobody asked for.
  const who = createHash('sha256').update(person).digest('hex').slice(0, 20);
  const place = db.collection(COLLECTIONS.usage).doc(name);
  return db.runTransaction(async (transaction) => {
    const stored = (await transaction.get(place)).data() ?? {};
    const isHour = stored.hour === hour;
    const isDay = stored.day === day;
    const inHour = isHour ? Number(stored.inHour) : 0;
    const inDay = isDay ? Number(stored.inDay) : 0;
    const events = isDay && Array.isArray(stored.events) ? (stored.events as unknown[]) : [];
    const people = isHour && isObject(stored.people) ? stored.people : {};
    const before = Number(people[who] ?? 0);
    if (events.includes(event) || inHour >= limit.hour || inDay >= limit.day || before >= (limit.each ?? Infinity)) return null;
    transaction.set(place, { hour, inHour: inHour + 1, day, inDay: inDay + 1, events: [...events, event], people: { ...people, [who]: before + 1 } });
    const fullUntil = inDay + 1 >= (limit.fullFrom ?? limit.day) ? (day + 1) * 24 * HOUR : inHour + 1 === limit.hour ? (hour + 1) * HOUR : null;
    return { fullUntil };
  });
}
