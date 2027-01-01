/** Every write the admin does. What is allowed is decided by firebase/firestore.rules, not here. */
import {
  changedDraft,
  COLLECTIONS,
  newDraft,
  publication,
  type Config,
  type Draft,
  type Published,
  type Version,
} from '@lampion-cms/core';
import {
  collection,
  doc,
  getDocs,
  limit,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
  where,
  type Firestore,
} from 'firebase/firestore';
import { same, valuesOf, withEdits, type Values } from './content.ts';

/** Someone else changed the same parts in the meantime. */
export class Conflict extends Error {
  readonly paths: string[];
  constructor(paths: string[]) {
    super('Someone else changed the same part.');
    this.paths = paths;
  }
}
/** The page is no longer what the editor checked. */
export class NotWhatWasChecked extends Error {}

/**
 * When two people save at the same moment, the rules refuse the second one because its
 * revision is taken. That looks the same as not being allowed. Trying again with the newest
 * data tells them apart.
 */
async function withRetry<T>(attempt: () => Promise<T>, tries = 3): Promise<T> {
  try {
    return await attempt();
  } catch (error) {
    if (tries <= 1 || (error as { code?: unknown }).code !== 'permission-denied') throw error;
    return withRetry(attempt, tries - 1);
  }
}

/**
 * Saves edits on top of the newest draft. When someone else changed other parts, both
 * changes stay. When they changed the same part, nothing is saved and `Conflict` says which.
 *
 * `from` holds what each edited part was when the editor started on it.
 */
export const saveEdits = (
  db: Firestore,
  config: Config,
  page: string,
  uid: string,
  edits: Values,
  from: Values,
): Promise<Draft> =>
  withRetry(() => runTransaction(db, async (transaction) => {
    const place = doc(db, COLLECTIONS.drafts, page);
    const stored = ((await transaction.get(place)).data() as Draft | undefined) ?? null;
    const now = valuesOf(config, page, stored);
    const conflicts = Object.keys(edits).filter(
      (path) => !same(now[path], from[path]) && !same(now[path], edits[path]),
    );
    if (conflicts.length > 0) throw new Conflict(conflicts);

    const by = { uid, now: serverTimestamp() as unknown };
    const content = withEdits(stored, edits);
    const draft = stored
      ? changedDraft(config, stored, content, by)
      : newDraft(config, page, by, content);
    transaction.set(place, draft);
    return draft;
  }));

/** Puts the saved draft on the website, and adds it to the history. */
export async function publishDraft(
  db: Firestore,
  page: string,
  uid: string,
  checked: { revision: number; isOnWebsite: boolean },
): Promise<void> {
  const versions = collection(db, COLLECTIONS.versions);
  // The history remembers old addresses of something that was taken off the website.
  const newest = checked.isOnWebsite
    ? undefined
    : (await getDocs(query(versions, where('item', '==', page), orderBy('publishedAt', 'desc'), limit(1)))).docs[0];
  const place = doc(versions);

  await withRetry(() => runTransaction(db, async (transaction) => {
    const draftPlace = doc(db, COLLECTIONS.drafts, page);
    const publishedPlace = doc(db, COLLECTIONS.published, page);
    const draft = (await transaction.get(draftPlace)).data() as Draft | undefined;
    const published = (await transaction.get(publishedPlace)).data() as Published | undefined;
    if (draft?.revision !== checked.revision) throw new NotWhatWasChecked();

    const last = published ?? (newest?.data() as Version | undefined) ?? null;
    const by = { uid, now: serverTimestamp() as unknown };
    const copies = publication<unknown>(draft, last, { item: page, version: place.id }, by);
    transaction.set(publishedPlace, copies.published);
    transaction.set(place, copies.version);
  }));
}
