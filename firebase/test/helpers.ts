/** Shared set-up: a small website with people in every position, inside the emulator. */
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { after, before, beforeEach } from 'node:test';
import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
  type RulesTestEnvironment,
} from '@firebase/rules-unit-testing';
import {
  deleteDoc,
  doc,
  getDoc,
  serverTimestamp,
  setDoc,
  setLogLevel,
  Timestamp,
  updateDoc,
  writeBatch,
  type Firestore,
} from 'firebase/firestore';
import bikeShop from '../../examples/bike-shop/lampion.config.ts';
import { changedDraft, emailDocuments, messageId, newDraft, publication, type Changes, type Draft, type Published, type Version, type What } from '../../packages/core/src/index.ts';

// Refusals are expected here. Without this, each one prints a warning.
setLogLevel('silent');

export const yes = assertSucceeds;
export const no = assertFails;

export const INVITE = 'abcdefghij0123456789';
export const inDays = (days: number) => Timestamp.fromMillis(Date.now() + days * 86_400_000 - 60_000);

let environment: RulesTestEnvironment;

/** The database as a person sees it. The name is both the login and the email address. */
export const as = (name: string, token: Record<string, unknown> = {}): Firestore =>
  environment
    .authenticatedContext(name, { email: `${name}@x.nl`, email_verified: true, ...token })
    .firestore() as unknown as Firestore;
export const stranger = (): Firestore =>
  environment.unauthenticatedContext().firestore() as unknown as Firestore;
export const storageAs = (name: string | null) =>
  (name === null ? environment.unauthenticatedContext() : environment.authenticatedContext(name)).storage();

/** Changes data without any rules, like someone with access to the Firebase project can. */
export const withoutRules = (change: (db: Firestore) => Promise<unknown>) =>
  environment.withSecurityRulesDisabled(async (context) => {
    await change(context.firestore() as unknown as Firestore);
  });
export const storageWithoutRules = (
  change: (storage: ReturnType<typeof storageAs>) => Promise<unknown>,
) =>
  environment.withSecurityRulesDisabled(async (context) => {
    await change(context.storage());
  });

/** `clearStorage` from Firebase skips folders, and all photos are in one. */
export const clearPhotos = () =>
  storageWithoutRules(async (storage) => {
    for (const folder of (await storage.ref('media').listAll()).prefixes) {
      await Promise.all((await folder.listAll()).items.map((photo) => photo.delete()));
    }
  });

export const put = (db: Firestore, path: string, data: object) => setDoc(doc(db, path), data);
export const read = async <T>(path: string): Promise<T> => {
  let data: unknown;
  await withoutRules(async (db) => {
    data = (await getDoc(doc(db, path))).data();
  });
  return data as T;
};

export const now = () => serverTimestamp();
/** With more languages than the example, to try the rules for them. */
const config = { ...bikeShop, site: { ...bikeShop.site, otherLanguages: { nl: {}, de: {}, fr: {}, es: {} } } };
export const draftBy = (uid: string, type: string, content: Parameters<typeof newDraft>[3] = {}) =>
  newDraft<unknown>(config, type, { uid, now: now() }, content);

/** A stored draft after a change, the way the admin saves it. `wrong` is for what it never does. */
export const edited = async (id: string, uid: string, changes: Changes = {}, wrong: object = {}) => ({
  ...changedDraft<unknown>(config, await read<Draft>(`drafts/${id}`), changes, { uid, now: now() }),
  ...wrong,
});

let count = 0;
export const newVersionId = () => `version-${String(++count).padStart(20, '0')}`;

/** Publishes the way the admin does. */
export const publish = async (
  db: Firestore,
  uid: string,
  id: string,
  wrong: { published?: object; version?: object; draft?: Draft; what?: What } = {},
) => {
  const draft = wrong.draft ?? (await read<Draft>(`drafts/${id}`));
  const current = (await read<Published | undefined>(`published/${id}`)) ?? null;
  const ids = { item: id, version: newVersionId() };
  const { published, version } = publication<unknown>(draft, current, ids, { uid, now: now() }, wrong.what);
  const batch = writeBatch(db);
  if (wrong.draft) batch.set(doc(db, 'drafts', id), wrong.draft);
  batch.set(doc(db, 'published', id), { ...published, ...wrong.published });
  batch.set(doc(db, 'versions', ids.version), { ...version, ...wrong.version });
  await batch.commit();
  return ids.version;
};

/** Deletes something in the bin for good, without its history. */
export const purge = (db: Firestore, uid: string, id: string, wrong: object = {}) => {
  const batch = writeBatch(db);
  batch.delete(doc(db, 'drafts', id));
  batch.set(doc(db, 'purged', id), { purgedAt: now(), purgedBy: uid, done: false, ...wrong });
  return batch.commit();
};

/** Asks to store a file, which has to happen before storing it. */
export const askUpload = (uid: string, path: string, wrong: object = {}) => {
  const [, audience, id, kind] = /^media\/([^/]*)\/([^.]*)\.(.*)$/.exec(path)!;
  return updateDoc(doc(as(uid), 'team', uid), { upload: { id, audience, kind, at: now(), ...wrong } });
};

/** Accepts an invitation the way the admin does. */
export const join = (db: Firestore, uid: string, change: object = {}, useUp = true) => {
  const member = { role: 'editor', email: `${uid}@x.nl`, inviteCode: INVITE, ...change };
  const batch = writeBatch(db);
  batch.set(doc(db, 'team', uid), member);
  if (useUp) batch.delete(doc(db, 'invites', member.inviteCode));
  return batch.commit();
};

/** Changes or removes a team member the way the admin does. */
export const manage = (db: Firestore, by: string, uid: string, role: string | null) => {
  const batch = writeBatch(db);
  if (role === null) batch.delete(doc(db, 'team', uid));
  else batch.update(doc(db, 'team', uid), { role });
  batch.update(doc(db, 'team', by), { managedTeamAt: now() });
  return batch.commit();
};

export const TEAM = {
  owner: 'owner',
  owner2: 'owner',
  editor: 'editor',
  // Roles that version 1 doesn't offer yet. The rules must already handle them.
  writer: 'writer',
  newsEditor: 'newsEditor',
  sly: 'sly',
};
export const ITEMS = { home: 'public', contact: 'public', post: 'public', ride: 'members', goldRide: 'gold' };

export function setUp(): void {
  before(async () => {
    const rules = (file: string) => readFileSync(new URL(`../${file}`, import.meta.url), 'utf8');
    environment = await initializeTestEnvironment({
      projectId: 'demo-lampion',
      firestore: { rules: rules('firestore.rules') },
      storage: { rules: rules('storage.rules') },
    });
  });
  after(() => environment.cleanup());

  beforeEach(async () => {
    await environment.clearFirestore();
    await withoutRules(async (db) => {
      const batch = writeBatch(db);
      const add = (path: string, data: object) => batch.set(doc(db, path), data);

      for (const [uid, role] of Object.entries(TEAM)) add(`team/${uid}`, { role, email: `${uid}@x.nl`, name: uid });
      add('roles/writer', { rights: ['content.edit'] });
      add('roles/newsEditor', { rights: ['content.edit:news', 'content.publish:news'] });
      add('roles/sly', { rights: ['people.manage', 'roles.manage', 'team.manage', 'owner'] });
      add(`invites/${INVITE}`, { email: 'new@x.nl', role: 'editor', expiresAt: inDays(1) });
      add('settings/visitors', { signup: 'approval' });
      add('settings/project', { plan: 'blaze', uploads: true });
      add('settings/forms', { open: true, keepDays: 90 });

      const visitors = {
        pending: {},
        member: { members: true },
        gold: { members: true, gold: inDays(1) },
        expired: { members: true, gold: inDays(-1) },
      };
      for (const [uid, audiences] of Object.entries(visitors)) {
        add(`visitors/${uid}`, { email: `${uid}@x.nl`, name: uid, audiences, blocked: false, createdAt: now() });
      }

      const types: Record<string, string> = { home: 'home', contact: 'contact', post: 'news' };
      for (const [id, audience] of Object.entries(ITEMS)) {
        const draft = draftBy('editor', types[id] ?? 'clubRides', { title: id, audience });
        add(`drafts/${id}`, draft);
        const ids = { item: id, version: `first-${id}` };
        const { published, version } = publication<unknown>(draft, null, ids, { uid: 'editor', now: now() });
        add(`published/${id}`, published);
        add(`versions/first-${id}`, version satisfies Version);
      }
      add('orders/bikes', { section: 'bikes', ids: ['b-1', 'a-1'] });
      // Written, but never published.
      add('drafts/secret', draftBy('editor', 'news', { title: 'Secret' }));
      await batch.commit();
    });
  });
}

export const remove = (db: Firestore, path: string) => deleteDoc(doc(db, path));
export const see = (db: Firestore, path: string) => getDoc(doc(db, path));

/** Asks for a login email the way the website and the admin do. `wrong` is for each of the two documents. */
export const askEmail = (db: Firestore, place: number, request: Parameters<typeof emailDocuments>[1], turn = 0, wrong: { emails?: object; emailTurns?: object } = {}) => {
  const id = messageId(new Date(), place);
  const person = createHash('sha256').update(`${request.kind} ${'email' in request ? request.email : 'uid' in request ? request.uid : ''}`).digest('hex');
  const batch = writeBatch(db);
  for (const [name, one] of Object.entries(emailDocuments({ id, turn: `${id.split('-')[0]}-${person}-${turn}` }, request))) {
    batch.set(doc(db, name, one.id), { ...one.data, createdAt: now(), ...wrong[name as keyof typeof wrong] });
  }
  return batch.commit();
};
