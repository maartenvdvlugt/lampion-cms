/** Visitors who signed up on the website. Only owners can see and change them: see firestore.rules. */
import { COLLECTIONS } from '@lampion-cms/core';
import {
  collection,
  doc,
  endAt,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  startAt,
  where,
  writeBatch,
  type DocumentData,
  type Firestore,
  type Query,
} from 'firebase/firestore';
import { withRetry } from './store.ts';

/** Who can become a member by themselves. */
export const SIGN_UPS = ['approval', 'open', 'closed'] as const;
export type SignUp = (typeof SIGN_UPS)[number];

export interface Visitor {
  uid: string;
  email: string;
  name: string;
  /** `waiting`: nobody decided yet. `off`: refused, or switched off later. */
  status: 'waiting' | 'member' | 'off';
}

/** What is stored can be anything. Someone without a pass that we know is still waiting. */
export function visitorOf(uid: string, data: DocumentData): Visitor {
  const text = (value: unknown) => (typeof value === 'string' ? value.trim() : '');
  const hasPass = Object.keys((data.audiences as object | undefined) ?? {}).length > 0;
  return { uid, email: text(data.email), name: text(data.name), status: data.blocked === true ? 'off' : hasPass ? 'member' : 'waiting' };
}

function follow(found: Query, use: (visitors: Visitor[]) => void): () => void {
  let isComplete = false;
  return onSnapshot(
    found,
    { includeMetadataChanges: true },
    ({ docs, metadata }) => {
      // Firebase first answers with what this browser already knows, which can be nobody or only some of them.
      isComplete ||= !metadata.fromCache;
      if (isComplete) use(docs.map((one) => visitorOf(one.id, one.data())));
    },
    () => {},
  );
}

/** More than this don't fit on a badge. */
export const MAX_WAITING = 100;
/** Who waits for an owner, the longest first. There can be more than `count`, so ask for one more to know. */
export const watchWaiting = (db: Firestore, use: (visitors: Visitor[]) => void, count = MAX_WAITING): (() => void) =>
  follow(query(collection(db, COLLECTIONS.visitors), where('audiences', '==', {}), where('blocked', '==', false), orderBy('createdAt'), limit(count)), use);

/**
 * The ones an owner decided about, by email address. `find` is how that address starts. Then it is
 * everyone, because between many requests a name is easier to find by its address.
 */
export const watchVisitors = (
  db: Firestore,
  find: string,
  count: number,
  use: (visitors: Visitor[], hasMore: boolean) => void,
): (() => void) => {
  const start = find.trim().toLowerCase();
  // The last character there is, so everything that starts with these letters comes before it.
  const range = start === '' ? [] : [startAt(start), endAt(`${start}\uf8ff`)];
  return follow(query(collection(db, COLLECTIONS.visitors), orderBy('email'), ...range, limit(count + 1)), (all) =>
    use(all.slice(0, count).filter(({ status }) => start !== '' || status !== 'waiting'), all.length > count),
  );
};

/** Lets someone see what is for members, or stops that. Refusing is the same as switching off. */
export async function decide(db: Firestore, visitor: Visitor, isMember: boolean): Promise<void> {
  if (!isMember) return refuse(db, visitor);
  const batch = writeBatch(db);
  batch.update(doc(db, COLLECTIONS.visitors, visitor.uid), { blocked: false, audiences: { members: true } });
  if (visitor.status === 'off') batch.delete(doc(db, COLLECTIONS.blocked, visitor.email));
  await batch.commit();
}

/**
 * Blocks the address too. Otherwise they could delete their login, and sign up again as someone new.
 * They can do that at this very moment, so it also works when their record is gone, or is a new one.
 */
async function refuse(db: Firestore, { uid, email, name }: Visitor): Promise<void> {
  const block = doc(db, COLLECTIONS.blocked, email);
  const visitors = collection(db, COLLECTIONS.visitors);
  // Twice, because someone can sign up between the search and the block. After the block nobody can.
  for (let round = 0; round < 2; round++) {
    const found = (await getDocs(query(visitors, where('email', '==', email)))).docs.map(({ ref }) => ref);
    await withRetry(() => runTransaction(db, async (transaction) => {
      const isBlocked = (await transaction.get(block)).exists();
      const there = (await Promise.all(found.map((place) => transaction.get(place)))).filter((one) => one.exists());
      if (!isBlocked) transaction.set(block, { blockedAt: serverTimestamp() });
      for (const one of there) if (one.data()!.blocked !== true) transaction.update(one.ref, { blocked: true, audiences: {} });
      // So the owner still sees who is blocked, and can change it later.
      if (there.length === 0) transaction.set(doc(visitors, uid), { email, name, audiences: {}, blocked: true, createdAt: serverTimestamp() });
    }));
  }
}

/** Forgets someone without access. After this they can sign up again. */
export async function forget(db: Firestore, { uid, email }: Visitor): Promise<void> {
  const batch = writeBatch(db);
  batch.delete(doc(db, COLLECTIONS.visitors, uid));
  batch.delete(doc(db, COLLECTIONS.blocked, email));
  await batch.commit();
}

/** Undefined while it isn't known yet. Nothing stored means that nobody can sign up. */
export const watchSignUp = (db: Firestore, use: (signUp: SignUp) => void): (() => void) =>
  onSnapshot(
    doc(db, COLLECTIONS.settings, 'visitors'),
    (found) => {
      const stored: unknown = found.data()?.signup;
      if (!found.exists() && found.metadata.fromCache) return;
      use(SIGN_UPS.find((one) => one === stored) ?? 'closed');
    },
    () => {},
  );
export const saveSignUp = (db: Firestore, signup: SignUp): Promise<void> => setDoc(doc(db, COLLECTIONS.settings, 'visitors'), { signup });
