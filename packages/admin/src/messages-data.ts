/** What visitors sent with a form. No screens in here. All of it was typed by strangers. */
import { COLLECTIONS, languagesOf, readMessage, type Config, type Message } from '@lampion-cms/core';
import type { User } from 'firebase/auth';
import {
  collection,
  doc,
  getDocsFromServer,
  limit,
  onSnapshot,
  orderBy,
  query,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
  type Firestore,
} from 'firebase/firestore';

// ---------- Settings ----------

/** In days. Null is always. Also in `/settings/forms` in firestore.rules. */
export const KEEP = [30, 90, 365, null] as const;
export interface FormSettings {
  /** Without this, Firebase refuses every message. */
  open: boolean;
  keepDays: (typeof KEEP)[number];
}

export const watchFormSettings = (db: Firestore, use: (settings: FormSettings) => void): (() => void) =>
  onSnapshot(
    doc(db, COLLECTIONS.settings, 'forms'),
    { includeMetadataChanges: true },
    (found) => {
      // Without a connection Firebase answers "nothing there", which isn't true.
      if (!found.exists() && found.metadata.fromCache) return;
      const keepDays = KEEP.find((days) => days === found.data()?.keepDays);
      // A value that we don't know deletes nothing.
      use({ open: found.data()?.open === true, keepDays: found.exists() ? (keepDays ?? null) : 90 });
    },
    () => {},
  );
export const saveFormSettings = (db: Firestore, settings: FormSettings): Promise<void> =>
  setDoc(doc(db, COLLECTIONS.settings, 'forms'), settings);

/** True when messages that are kept now would be deleted. */
export const keepsShorter = (now: FormSettings['keepDays'], next: FormSettings['keepDays']): boolean =>
  (next ?? Infinity) < (now ?? Infinity);

// ---------- Reading ----------

export interface Received extends Message {
  id: string;
  read: boolean;
  createdAt: Timestamp;
}

/** Counting further costs reads and helps nobody. */
export const MANY = 99;
/** How many are new, at most one more than `MANY`. */
export const watchNew = (db: Firestore, use: (count: number) => void): (() => void) =>
  onSnapshot(
    query(collection(db, COLLECTIONS.messages), where('read', '==', false), limit(MANY + 1)),
    (found) => use(found.size),
    () => {},
  );

/** The newest ones. `hasMore` when there are older ones too. */
export const watchMessages = (
  db: Firestore,
  config: Config,
  count: number,
  use: (messages: Received[], hasMore: boolean) => void,
): (() => void) =>
  onSnapshot(
    query(collection(db, COLLECTIONS.messages), orderBy('createdAt', 'desc'), limit(count + 1)),
    { includeMetadataChanges: true },
    (found) => {
      if (found.empty && found.metadata.fromCache) return;
      const all = found.docs.map((one): Received => {
        const data = one.data();
        return { ...readMessage(config, data), id: one.id, read: data.read === true, createdAt: data.createdAt as Timestamp };
      });
      use(all.slice(0, count), all.length > count);
    },
    () => {},
  );

/** What the form is called, or nothing when the developer removed it. */
export const formLabel = (config: Config, { form }: Pick<Message, 'form'>): string | undefined =>
  config.forms && Object.hasOwn(config.forms, form) ? config.forms[form]?.label : undefined;

/** Only a language of the website. A stranger can store anything, and a browser fails on a code that can't exist. */
export const languageOf = (config: Config, { language }: Pick<Message, 'language'>): string | undefined => {
  const all = languagesOf(config);
  return all.length > 1 ? all.find((one) => one === language) : undefined;
};

/** Opens a new email. The address comes from a stranger, so it can't add anything else to the link. */
export const replyLink = (email: string, subject: string): string =>
  `mailto:${encodeURIComponent(email)}?subject=${encodeURIComponent(subject)}`;

// ---------- Writing ----------

export const markRead = (db: Firestore, id: string): Promise<void> =>
  updateDoc(doc(db, COLLECTIONS.messages, id), { read: true });

/** The most that Firestore accepts in one go. */
const BATCH = 500;

export async function deleteMessages(db: Firestore, ids: readonly string[]): Promise<void> {
  for (let from = 0; from < ids.length; from += BATCH) {
    const batch = writeBatch(db);
    for (const id of ids.slice(from, from + BATCH)) batch.delete(doc(db, COLLECTIONS.messages, id));
    await batch.commit();
  }
}

/**
 * Deletes messages that are older than the owner wants to keep. There is no server that can do
 * this, so it happens when someone opens the admin.
 */
export async function deleteOld(db: Firestore, keepDays: FormSettings['keepDays'], now: Date): Promise<number> {
  if (keepDays === null || Number.isNaN(now.getTime())) return 0;
  const before = Timestamp.fromMillis(now.getTime() - keepDays * 86_400_000);
  const old = query(collection(db, COLLECTIONS.messages), where('createdAt', '<', before), limit(BATCH));
  for (let deleted = 0; ; ) {
    const found = await getDocsFromServer(old);
    await deleteMessages(db, found.docs.map(({ id }) => id));
    deleted += found.size;
    if (found.size < BATCH) return deleted;
  }
}

/** The time at Firebase, at most an hour behind. The clock of a computer can be years ahead, and that would delete everything. */
export const timeAtFirebase = async (user: User): Promise<Date> => new Date((await user.getIdTokenResult()).issuedAtTime);
