/** Who can use the admin, and invitations for others. Only owners can change this: see firestore.rules. */
import { COLLECTIONS, type ROLES } from '@lampion-cms/core';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  query,
  serverTimestamp,
  Timestamp,
  where,
  writeBatch,
  type DocumentData,
  type Firestore,
} from 'firebase/firestore';
import type { User } from 'firebase/auth';

export type Role = keyof typeof ROLES;
export interface Member {
  uid: string;
  role: string;
  email: string;
  name: string;
}
export interface Invite {
  /** Part of the link. Nobody can guess it. */
  code: string;
  email: string;
  role: string;
  expiresAt: Date;
}

const text = (value: unknown): string => (typeof value === 'string' ? value : '');
const memberOf = (uid: string, data: DocumentData): Member => ({
  uid,
  role: text(data.role),
  email: text(data.email),
  name: text(data.name).trim(),
});
const inviteOf = (code: string, data: DocumentData): Invite => ({
  code,
  email: text(data.email),
  role: text(data.role),
  expiresAt: (data.expiresAt as Timestamp).toDate(),
});

/** Owners first, and then by name. */
export const inTeamOrder = (members: Member[], locale: string): Member[] =>
  members.toSorted(
    (a, b) =>
      Number(b.role === 'owner') - Number(a.role === 'owner') ||
      (a.name || a.email).localeCompare(b.name || b.email, locale),
  );

/** Follows the team and the open invitations. Gives back how to stop. */
export function watchTeam(
  db: Firestore,
  onTeam: (members: Member[]) => void,
  onInvites: (invites: Invite[]) => void,
): () => void {
  const follow = <T>(name: string, read: (id: string, data: DocumentData) => T, use: (found: T[]) => void) =>
    onSnapshot(
      collection(db, name),
      { includeMetadataChanges: true },
      (found) => {
        // Without a connection Firebase answers "nothing there", which isn't true.
        if (found.empty && found.metadata.fromCache) return;
        use(found.docs.map((one) => read(one.id, one.data())));
      },
      () => {},
    );
  const stops = [follow(COLLECTIONS.team, memberOf, onTeam), follow(COLLECTIONS.invites, inviteOf, onInvites)];
  return () => stops.forEach((stop) => stop());
}

/** 32 letters, numbers, dashes and underscores. */
export const newCode = (): string =>
  btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(24)))).replace(/\+/g, '-').replace(/\//g, '_');

/** The rules allow 7 days. An hour less, because the clock of a computer can be ahead. */
const VALID = (7 * 24 - 1) * 3_600_000;

const invitesFor = async (db: Firestore, email: string) =>
  (await getDocs(query(collection(db, COLLECTIONS.invites), where('email', '==', email)))).docs;

/** Makes an invitation. An older one for the same address stops working. */
export async function invite(db: Firestore, address: string, role: Role): Promise<Invite> {
  const email = address.trim().toLowerCase();
  const code = newCode();
  const expiresAt = Timestamp.fromMillis(Date.now() + VALID);
  const batch = writeBatch(db);
  for (const old of await invitesFor(db, email)) batch.delete(old.ref);
  batch.set(doc(db, COLLECTIONS.invites, code), { email, role, expiresAt });
  await batch.commit();
  return { code, email, role, expiresAt: expiresAt.toDate() };
}

export const withdraw = (db: Firestore, code: string): Promise<void> =>
  deleteDoc(doc(db, COLLECTIONS.invites, code));

/**
 * Gives someone another role, or takes away their access with `null`. An owner can't do this to
 * themselves, so one owner always remains.
 */
export async function changeMember(db: Firestore, by: string, member: Member, role: Role | null): Promise<void> {
  const batch = writeBatch(db);
  const place = doc(db, COLLECTIONS.team, member.uid);
  if (role === null) {
    batch.delete(place);
    // Otherwise they could come back with a link that they still have.
    for (const open of await invitesFor(db, member.email)) batch.delete(open.ref);
  } else {
    batch.update(place, { role });
  }
  // The rules need this, so two owners can't remove each other at the same moment.
  batch.update(doc(db, COLLECTIONS.team, by), { managedTeamAt: serverTimestamp() });
  await batch.commit();
}

// ---------- For the person who is invited ----------

/** The invitation, or null when it isn't for this person, was used, or is too old. */
export async function readInvite(db: Firestore, code: string): Promise<Invite | null> {
  try {
    const found = await getDoc(doc(db, COLLECTIONS.invites, code));
    const open = found.exists() ? inviteOf(code, found.data()) : null;
    return open && open.expiresAt.getTime() > Date.now() ? open : null;
  } catch (error) {
    // The rules give the same answer for "not for you" and "doesn't exist".
    if ((error as { code?: unknown }).code === 'permission-denied') return null;
    throw error;
  }
}

/** Uses up the invitation. */
export async function join(db: Firestore, user: Pick<User, 'uid'>, { code, email, role }: Invite, name: string): Promise<void> {
  const batch = writeBatch(db);
  batch.set(doc(db, COLLECTIONS.team, user.uid), { role, email, name: name.trim(), inviteCode: code });
  batch.delete(doc(db, COLLECTIONS.invites, code));
  await batch.commit();
}
