/** Every write the admin does. What is allowed is decided by firebase/firestore.rules, not here. */
import {
  allTranslations,
  baseOf,
  changedDraft,
  COLLECTIONS,
  isIn,
  isSame,
  languagesOf,
  newDraft,
  publication,
  restoredDraft,
  sectionOf,
  settled,
  slugKeys,
  type Config,
  type Draft,
  type Published,
  type Version,
  type What,
} from '@lampion-cms/core';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
  updateDoc,
  where,
  writeBatch,
  type Firestore,
  type Transaction,
} from 'firebase/firestore';
import { problemsIn, same, valuesOf, withAllEdits, type Place, type Values } from './content.ts';

/** Someone else changed the same parts in the meantime. */
export class Conflict extends Error {
  readonly paths: string[];
  constructor(paths: string[]) {
    super('Someone else changed the same part.');
    this.paths = paths;
  }
}
/** Someone deleted it for good while it was open here. Saving would bring it back. */
export class Gone extends Error {}
/** The page is no longer what the editor checked. */
export class NotWhatWasChecked extends Error {}

/**
 * When two people save at the same moment, the rules refuse the second one because its
 * revision is taken. That looks the same as not being allowed. Trying again with the newest
 * data tells them apart.
 *
 * It also looks the same when the first try worked and only its answer got lost: then the browser
 * sends it again by itself. So what can't be done twice first looks whether it is done already.
 */
export async function withRetry<T>(attempt: () => Promise<T>, tries = 3): Promise<T> {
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
 * `from` holds what each edited part was when the editor started on it. `isNew` is false when
 * there was a draft before: then a missing one was deleted for good, and it stays away.
 */
export const saveEdits = (
  db: Firestore,
  config: Config,
  page: Place,
  uid: string,
  edits: Values,
  from: Values,
  isNew = true,
): Promise<Draft> =>
  withRetry(() => runTransaction(db, async (transaction) => {
    const place = doc(db, COLLECTIONS.drafts, page.id);
    const stored = ((await transaction.get(place)).data() as Draft | undefined) ?? null;
    // Also when it was new here, and someone else saved it and deleted it in the meantime.
    if (!stored && (!isNew || (await transaction.get(doc(db, COLLECTIONS.purged, page.id))).exists())) throw new Gone();
    const now = valuesOf(config, page.type, stored);
    const conflicts = Object.keys(edits).filter(
      (path) => !same(now[path], from[path]) && !same(now[path], edits[path]),
    );
    if (conflicts.length > 0) throw new Conflict(conflicts);

    const by = { uid, now: serverTimestamp() as unknown };
    const content = withAllEdits(config, page.type, stored, edits);
    const draft = stored
      ? changedDraft(config, stored, content, by)
      : newDraft(config, page.type, by, content);
    transaction.set(place, draft);
    return draft;
  }));

/** The language of the admin, for this person on every computer and phone. */
export const saveLanguage = (db: Firestore, uid: string, language: string): Promise<void> =>
  updateDoc(doc(db, COLLECTIONS.team, uid), { language });

/**
 * Puts the saved draft on the website, and adds it to the history. Checks the draft itself again:
 * the screen can be behind, and the security rules don't look inside the fields.
 */
export async function publishDraft(
  db: Firestore,
  config: Config,
  page: string,
  uid: string,
  checked: { revision: number; isOnWebsite: boolean },
  /** Which languages. The others stay as they are on the website. */
  what: Required<What> = { main: true, translations: [] },
): Promise<string> {
  const versions = collection(db, COLLECTIONS.versions);
  // The history remembers old addresses of something that was taken off the website.
  const [newest] = checked.isOnWebsite ? [] : await readHistory(db, page, 1);
  const place = doc(versions);

  await withRetry(() => runTransaction(db, async (transaction) => {
    const draftPlace = doc(db, COLLECTIONS.drafts, page);
    const publishedPlace = doc(db, COLLECTIONS.published, page);
    const stored = (await transaction.get(draftPlace)).data() as Draft | undefined;
    const published = (await transaction.get(publishedPlace)).data() as Published | undefined;
    if (published?.version === place.id) return;
    if (stored?.revision !== checked.revision) throw new NotWhatWasChecked();
    // Before looking at the addresses: see `/turns` in firestore.rules.
    const turn = doc(db, COLLECTIONS.turns, stored.type);
    await transaction.get(turn);

    // Someone who writes around the admin can leave texts in the draft that no visitor may see.
    const isSettled = isSame(settled(config, allTranslations(stored)).translations, stored.translations);
    const draft = isSettled ? stored : changedDraft(config, stored, {}, { uid, now: serverTimestamp() as unknown });
    const languages = { main: what.main, translations: withWhatFollows(config, draft, what.translations) };
    const copies = publication<unknown>(draft, published ?? newest?.version ?? null, { item: page, version: place.id }, { uid, now: serverTimestamp() }, languages);
    for (const language of [...(what.main ? [config.site.language] : []), ...what.translations]) {
      // Someone can also take a page out of a language. Then there is nothing to check.
      if (problemsIn(config, page, copies.published, language).some(({ code }) => code !== 'not-in-language')) throw new NotWhatWasChecked();
    }
    const slugs = await ownAddresses(db, config, copies.published, page);
    copies.published.slugs = copies.version.slugs = slugs;
    if (!isSettled) transaction.set(draftPlace, draft);
    transaction.set(turn, { at: serverTimestamp() });
    putOnWebsite(db, transaction, copies);
  }));
  return place.id;
}

/** Leaving out "nl-NL" also leaves out "nl-BE", which has nothing of its own to publish then. */
function withWhatFollows(config: Config, draft: Draft, chosen: readonly string[]): string[] {
  const gone = (language: string) => !isIn(config, draft, language);
  const follows = languagesOf(config).filter((language) => {
    const base = baseOf(config, language) ?? '';
    return gone(language) && (chosen.includes(base) || draft.translations[base]?.hidden === true);
  });
  return [...new Set([...chosen, ...follows])];
}

/**
 * Every address that this item keeps, now and from before. Another item can have taken an old one while
 * this was off the website: then that one keeps it. When it took one that is needed now, nothing is
 * published, and the editor chooses another address.
 */
async function ownAddresses(db: Firestore, config: Config, { type, slug, translations, slugs }: Published, item: string): Promise<string[]> {
  const others = languagesOf(config).slice(1);
  const now = new Set([...(slug === null ? [] : [slug]), ...Object.entries(translations).flatMap(([language, one]) => (one.slug === null ? [] : [`${language}/${one.slug}`]))]);
  // Visitors in every language can use the address of the main language.
  const sameAs = (address: string): string[] => {
    const [last = '', language] = address.split('/').reverse();
    return now.has(address) || language === undefined
      ? [last, ...others.map((one) => `${one}/${last}`)]
      : [address, ...slugKeys(config, language, last)];
  };
  const wanted = [...new Set(slugs.flatMap(sameAs))];
  const taken = new Set<string>();
  // Firebase looks for at most 30 at a time.
  for (let from = 0; from < wanted.length; from += 30) {
    const same = query(
      collection(db, COLLECTIONS.published),
      where('type', '==', type),
      where('slugs', 'array-contains-any', wanted.slice(from, from + 30)),
    );
    for (const other of (await getDocs(same)).docs) if (other.id !== item) for (const one of (other.data() as Published).slugs) taken.add(one);
  }
  const free = slugs.filter((address) => !sameAs(address).some((one) => taken.has(one)));
  if ([...now].some((address) => !free.includes(address))) throw new NotWhatWasChecked();
  return free;
}

function putOnWebsite(db: Firestore, transaction: Transaction, { published, version }: ReturnType<typeof publication<unknown>>): void {
  transaction.set(doc(db, COLLECTIONS.published, version.item), published);
  transaction.set(doc(db, COLLECTIONS.versions, published.version), version);
}

// ---------- Lists ----------

/** Visitors don't see it any more. The draft and the history stay. */
export const takeOff = (db: Firestore, item: string): Promise<void> =>
  deleteDoc(doc(db, COLLECTIONS.published, item));

/** Into the bin, and off the website in the same step. Or out of the bin, and not back on the website. */
export const setInBin = (db: Firestore, config: Config, item: string, uid: string, inBin: boolean): Promise<Draft> =>
  withRetry(() => runTransaction(db, async (transaction) => {
    const place = doc(db, COLLECTIONS.drafts, item);
    const stored = (await transaction.get(place)).data() as Draft | undefined;
    if (!stored) throw new NotWhatWasChecked();
    const live = doc(db, COLLECTIONS.published, item);
    const isLive = (await transaction.get(live)).exists();
    const by = { uid, now: serverTimestamp() as unknown };
    const draft = { ...changedDraft(config, stored, {}, by), deletedAt: inBin ? by.now : null };
    transaction.set(place, draft);
    if (inBin && isLive) transaction.delete(live);
    return draft;
  }));

/**
 * Out of the bin and gone, with its whole history. Only owners can. The item goes first, so nobody
 * can put it back while its history disappears. Its id stays in `purged`, to find the rest.
 */
export async function deleteForGood(db: Firestore, item: string, uid: string): Promise<void> {
  const place = doc(db, COLLECTIONS.drafts, item);
  const note = doc(db, COLLECTIONS.purged, item);
  await withRetry(() => runTransaction(db, async (transaction) => {
    if ((await transaction.get(note)).exists()) return;
    // Someone may have put it back just now.
    if (!((await transaction.get(place)).data() as Draft | undefined)?.deletedAt) throw new NotWhatWasChecked();
    transaction.delete(place);
    transaction.set(note, { purgedAt: serverTimestamp(), purgedBy: uid, done: false });
  }));
  await deleteHistory(db, item);
}

/** What is left when the connection was lost halfway. */
export async function finishDeleting(db: Firestore): Promise<void> {
  const left = await getDocs(query(collection(db, COLLECTIONS.purged), where('done', '==', false), limit(20)));
  for (const { id } of left.docs) await deleteHistory(db, id);
}

async function deleteHistory(db: Firestore, item: string): Promise<void> {
  for (;;) {
    const some = await getDocs(query(collection(db, COLLECTIONS.versions), where('item', '==', item), limit(200)));
    if (some.empty) break;
    const batch = writeBatch(db);
    for (const version of some.docs) batch.delete(version.ref);
    await batch.commit();
  }
  await updateDoc(doc(db, COLLECTIONS.purged, item), { done: true });
}

/** The order that an editor made by hand. Refused when someone else changed it in the meantime. */
export const publishOrder = (db: Firestore, config: Config, type: string, ids: string[], from: string[]): Promise<void> =>
  runTransaction(db, async (transaction) => {
    const place = doc(db, COLLECTIONS.orders, type);
    const stored = (await transaction.get(place)).data()?.ids ?? [];
    if (!same(stored, from)) throw new NotWhatWasChecked();
    transaction.set(place, { section: sectionOf(type, config.types[type]!), ids });
  });

// ---------- History ----------

export interface Entry {
  id: string;
  version: Version;
}

/** Newest first. */
export async function readHistory(db: Firestore, page: string, count: number): Promise<Entry[]> {
  const newest = query(
    collection(db, COLLECTIONS.versions),
    where('item', '==', page),
    orderBy('publishedAt', 'desc'),
    limit(count),
  );
  return (await getDocs(newest)).docs.map((found) => ({ id: found.id, version: found.data() as Version }));
}

/** One version, or null when it doesn't exist or belongs to something else. */
export async function readVersion(db: Firestore, page: string, id: string): Promise<Version | null> {
  const version = (await getDoc(doc(db, COLLECTIONS.versions, id))).data() as Version | undefined;
  return version?.item === page ? version : null;
}

/**
 * An old version becomes the draft. The website stays the same until someone publishes it.
 * Who may see it can only become stricter. Otherwise an old text could make a page for members
 * public, or a text from when it was for members could end up on a public page.
 */
export const restoreVersion = (
  db: Firestore,
  config: Config,
  page: string,
  uid: string,
  version: Version,
  /** The draft that will be replaced. Refused when someone changed it in the meantime. */
  revision: number | null,
): Promise<Draft> =>
  withRetry(() => runTransaction(db, async (transaction) => {
    const place = doc(db, COLLECTIONS.drafts, page);
    const stored = (await transaction.get(place)).data() as Draft | undefined;
    if (!stored || stored.revision !== revision) throw new NotWhatWasChecked();
    const draft = restoredDraft(config, stored, { ...version, audience: version.audience === 'public' ? stored.audience : version.audience }, { uid, now: serverTimestamp() as unknown });
    transaction.set(place, draft);
    return draft;
  }));

const time = (timestamp: unknown): number => (timestamp as { toMillis(): number }).toMillis();

/**
 * False when it was off the website in between: then visitors didn't see the version before this
 * one. Also false when a language is new, because putting the old version back would leave it there.
 * And false when that would make something for members public again: only a person decides that.
 */
export const wasReplaced = (before: Version, live: Pick<Published, 'firstPublishedAt' | 'translations' | 'audience'>): boolean =>
  (before.audience !== 'public' || live.audience === 'public') &&
  time(before.publishedAt) >= time(live.firstPublishedAt) &&
  Object.keys(live.translations).every((language) => Object.hasOwn(before.translations, language));

/**
 * Right after publishing: puts the version before it back on the website, in one step.
 * Refused when anything changed since then, because that would be lost.
 */
export async function undoPublishing(
  db: Firestore,
  config: Config,
  page: string,
  uid: string,
  published: string,
): Promise<void> {
  const [newest, before] = await readHistory(db, page, 2);
  if (newest?.id !== published || !before) throw new NotWhatWasChecked();
  const place = doc(collection(db, COLLECTIONS.versions));

  await withRetry(() => runTransaction(db, async (transaction) => {
    const draftPlace = doc(db, COLLECTIONS.drafts, page);
    const stored = (await transaction.get(draftPlace)).data() as Draft | undefined;
    const live = (await transaction.get(doc(db, COLLECTIONS.published, page))).data() as Published | undefined;
    if (live?.version === place.id) return;
    if (!stored || live?.version !== published || live.revision !== stored.revision || !wasReplaced(before.version, live)) throw new NotWhatWasChecked();
    const languages = Object.keys(live.translations);
    if (!languages.every((language) => isSame(live.translations[language], stored.translations[language]))) throw new NotWhatWasChecked();

    const turn = doc(db, COLLECTIONS.turns, stored.type);
    await transaction.get(turn);

    const draft = restoredDraft(config, stored, before.version, { uid, now: serverTimestamp() as unknown });
    const translations = Object.keys(before.version.translations);
    const copies = publication<unknown>(draft, live, { item: page, version: place.id }, { uid, now: serverTimestamp() }, { translations });
    copies.published.slugs = copies.version.slugs = await ownAddresses(db, config, copies.published, page);
    transaction.set(draftPlace, draft);
    transaction.set(turn, { at: serverTimestamp() });
    putOnWebsite(db, transaction, copies);
  }));
}
