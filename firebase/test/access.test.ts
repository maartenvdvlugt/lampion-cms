/**
 * Everyone who can come by, against everything that is stored: who can do what, and who is refused.
 *
 * The first test fails when the rules have a collection, a path or a role that isn't in this table.
 * So add a new one here, with a request that works for the right people. Otherwise a refusal says
 * nothing: everyone is refused when the request itself is wrong. Details are in the other tests.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { beforeEach, test } from 'node:test';
import { collection, doc, getDoc, getDocs, query, setDoc, updateDoc, where, type Firestore } from 'firebase/firestore';
import { COLLECTIONS, messageId, ROLES } from '../../packages/core/src/index.ts';
import {
  as, askEmail, clearPhotos, draftBy, edited, inDays, INVITE, ITEMS, manage, no, now, publish, purge, put, remove, see, setUp, storageAs,
  storageWithoutRules, stranger, withoutRules,
} from './helpers.ts';

setUp();

const VISITORS = ['stranger', 'loginOnly', 'pending', 'blocked', 'expired', 'member', 'gold'];
/** `owner` and `editor` are the roles of today. The others have roles that come later. */
const TEAM = ['owner', 'editor', 'writer', 'newsEditor', 'sly'];
const EVERYONE = [...VISITORS, ...TEAM];

type Do = (db: Firestore, who: string) => Promise<unknown>;
/** Who it works for, and the request itself. */
type Access = [who: string[], request: Do];
type Row = Record<'get' | 'list' | 'create' | 'update' | 'delete', Access>;

const list = (name: string): Do => (db) => getDocs(collection(db, name));
const listFor = (audience: string): Do => (db) => getDocs(query(collection(db, 'published'), where('audience', '==', audience)));
const FILE = 'a'.repeat(20);
const aboutFile = (who: string) => ({
  audience: 'public', kind: 'jpg', name: 'bike.jpg', alt: '', decorative: false, width: 800, height: 600, size: 9, createdAt: now(), createdBy: who,
});
const SENT = '100000-01';
const TURN = `100000-${'a'.repeat(64)}-0`;
const aMessage = () => ({ form: 'contact', language: 'en', fields: '{}', createdAt: now(), read: false });
const words = (who: string) => ({ subject: 'a', text: 'b', button: 'c', after: '', updatedAt: now(), updatedBy: who });
const NEWS = ['owner', 'editor', 'newsEditor'];

const DATABASE: Record<string, Row> = {
  'team': {
    get: [['owner', 'editor'], (db) => see(db, 'team/editor')],
    list: [['owner'], list('team')],
    // Joining with an invitation is in people.test.ts. Without one, nobody can add anybody.
    create: [[], (db, who) => put(db, `team/${TEAM.includes(who) ? 'friend' : who}`, { role: 'owner', email: `${who}@x.nl`, inviteCode: INVITE })],
    update: [['owner'], (db, who) => manage(db, who, 'owner2', 'editor')],
    delete: [['owner'], (db, who) => manage(db, who, 'owner2', null)],
  },
  'invites': {
    get: [['owner'], (db) => see(db, `invites/${INVITE}`)],
    list: [['owner'], list('invites')],
    create: [['owner'], (db) => put(db, `invites/${'n'.repeat(20)}`, { email: 'friend@x.nl', role: 'owner', expiresAt: inDays(1) })],
    update: [[], (db) => updateDoc(doc(db, `invites/${INVITE}`), { role: 'owner' })],
    delete: [['owner'], (db) => remove(db, `invites/${INVITE}`)],
  },
  'roles': {
    get: [TEAM, (db) => see(db, 'roles/writer')],
    list: [TEAM, list('roles')],
    create: [[], (db) => put(db, 'roles/boss', { rights: ['content.edit'] })],
    update: [[], (db) => put(db, 'roles/writer', { rights: ['content.publish'] })],
    delete: [[], (db) => remove(db, 'roles/writer')],
  },
  'settings/visitors': {
    get: [EVERYONE, (db) => see(db, 'settings/visitors')],
    list: [[], list('settings')],
    create: [['owner'], async (db) => put(db, 'settings/visitors', { signup: 'open' })],
    update: [['owner'], (db) => updateDoc(doc(db, 'settings/visitors'), { signup: 'open' })],
    delete: [[], (db) => remove(db, 'settings/visitors')],
  },
  'settings/project': {
    get: [TEAM, (db) => see(db, 'settings/project')],
    list: [[], list('settings')],
    create: [['owner'], (db) => put(db, 'settings/project', { plan: 'blaze', uploads: true })],
    update: [['owner'], (db) => updateDoc(doc(db, 'settings/project'), { plan: 'blaze', uploads: true })],
    delete: [[], (db) => remove(db, 'settings/project')],
  },
  'settings/forms': {
    get: [EVERYONE, (db) => see(db, 'settings/forms')],
    list: [[], list('settings')],
    create: [['owner'], (db) => put(db, 'settings/forms', { open: true, keepDays: 30 })],
    update: [['owner'], (db) => updateDoc(doc(db, 'settings/forms'), { keepDays: 30 })],
    delete: [[], (db) => remove(db, 'settings/forms')],
  },
  'settings/rebuild': {
    get: [[], (db) => see(db, 'settings/rebuild')],
    list: [[], list('settings')],
    create: [['owner'], (db) => put(db, 'settings/rebuild', { askedAt: now() })],
    update: [['owner'], (db) => put(db, 'settings/rebuild', { askedAt: now() })],
    delete: [[], (db) => remove(db, 'settings/rebuild')],
  },
  'settings/emails': {
    get: [['owner'], (db) => see(db, 'settings/emails')],
    list: [[], list('settings')],
    create: [['owner'], (db) => put(db, 'settings/emails', { messagesTo: ['owner'] })],
    update: [['owner'], (db) => put(db, 'settings/emails', { messagesTo: [] })],
    delete: [[], (db) => remove(db, 'settings/emails')],
  },
  'settings/emailTest': {
    get: [[], (db) => see(db, 'settings/emailTest')],
    list: [[], list('settings')],
    create: [['owner'], (db, who) => put(db, 'settings/emailTest', { askedAt: now(), by: who })],
    update: [['owner'], (db, who) => put(db, 'settings/emailTest', { askedAt: now(), by: who })],
    delete: [[], (db) => remove(db, 'settings/emailTest')],
  },
  'templates': {
    get: [['owner'], (db) => see(db, 'templates/password_en')],
    list: [['owner'], list('templates')],
    create: [['owner'], (db, who) => put(db, 'templates/confirm_nl-BE', words(who))],
    update: [['owner'], (db, who) => put(db, 'templates/password_en', words(who))],
    delete: [['owner'], (db) => remove(db, 'templates/password_en')],
  },
  // Anyone can ask for a new password. Nobody sees who did.
  'emails': {
    get: [[], (db) => see(db, `emails/${SENT}`)],
    list: [[], list('emails')],
    create: [EVERYONE, (db) => askEmail(db, 2, { kind: 'password', email: 'a@x.nl', language: 'en', page: '' })],
    update: [[], (db) => put(db, `emails/${SENT}`, { email: 'b@x.nl' })],
    delete: [[], (db) => remove(db, `emails/${SENT}`)],
  },
  // Only together with a request, which is `emails` above.
  'emailTurns': {
    get: [[], (db) => see(db, `emailTurns/${TURN}`)],
    list: [[], list('emailTurns')],
    create: [[], (db) => put(db, `emailTurns/${messageId(new Date(), 0).split('-')[0]}-${'a'.repeat(64)}-0`, { request: SENT, createdAt: now() })],
    update: [[], (db) => put(db, `emailTurns/${TURN}`, { request: '100000-02', createdAt: now() })],
    delete: [[], (db) => remove(db, `emailTurns/${TURN}`)],
  },
  // Only server functions write these two, and they go around the rules.
  'plugins': {
    get: [['owner'], (db) => see(db, 'plugins/rebuild')],
    list: [[], list('plugins')],
    create: [[], (db) => put(db, 'plugins/new', { problem: null })],
    update: [[], (db) => put(db, 'plugins/rebuild', { problem: null })],
    delete: [[], (db) => remove(db, 'plugins/rebuild')],
  },
  'usage': {
    get: [[], (db) => see(db, 'usage/rebuild')],
    list: [[], list('usage')],
    create: [[], (db) => put(db, 'usage/new', { last: null })],
    update: [[], (db) => put(db, 'usage/rebuild', { last: null })],
    delete: [[], (db) => remove(db, 'usage/rebuild')],
  },
  // The only place where a stranger can write.
  'messages': {
    get: [['owner', 'editor'], (db) => see(db, `messages/${SENT}`)],
    list: [['owner', 'editor'], list('messages')],
    create: [EVERYONE, (db) => put(db, `messages/${messageId(new Date(), 2)}`, aMessage())],
    update: [['owner', 'editor'], (db) => updateDoc(doc(db, `messages/${SENT}`), { read: true })],
    delete: [['owner', 'editor'], (db) => remove(db, `messages/${SENT}`)],
  },
  'media': {
    get: [TEAM, (db) => see(db, `media/${FILE}`)],
    list: [TEAM, list('media')],
    create: [['owner', 'editor', 'writer'], (db, who) => put(db, `media/${letterOf(who).repeat(20)}`, aboutFile(who))],
    update: [['owner', 'editor', 'writer'], (db) => updateDoc(doc(db, `media/${FILE}`), { alt: 'A red bike' })],
    delete: [['owner'], (db) => remove(db, `media/${FILE}`)],
  },
  'visitors': {
    get: [['owner', 'member'], (db) => see(db, 'visitors/member')],
    list: [['owner'], list('visitors')],
    // Signing up is in people.test.ts. Here someone gives themselves a pass right away.
    create: [[], (db, who) => put(db, `visitors/${VISITORS.slice(2).includes(who) ? 'friend' : who}`, {
      email: `${who}@x.nl`, audiences: { members: true }, blocked: false, createdAt: now(),
    })],
    update: [['owner'], (db) => updateDoc(doc(db, 'visitors/pending'), { audiences: { members: true } })],
    delete: [['owner', 'pending'], (db) => remove(db, 'visitors/pending')],
  },
  'blocked': {
    get: [['owner'], (db) => see(db, 'blocked/old@x.nl')],
    list: [['owner'], list('blocked')],
    create: [['owner'], (db) => put(db, 'blocked/new@x.nl', { blockedAt: now() })],
    update: [[], (db) => put(db, 'blocked/old@x.nl', { blockedAt: now() })],
    delete: [['owner'], (db) => remove(db, 'blocked/old@x.nl')],
  },
  'drafts': {
    get: [TEAM, (db) => see(db, 'drafts/secret')],
    list: [TEAM, list('drafts')],
    create: [[...NEWS, 'writer'], (db, who) => put(db, 'drafts/new-1', draftBy(who, 'news', { title: 'New' }))],
    update: [[...NEWS, 'writer'], async (db, who) => put(db, 'drafts/post', await edited('post', who, { title: 'Changed' }))],
    delete: [['owner'], (db, who) => purge(db, who, 'inBin-1')],
  },
  'purged': {
    get: [TEAM, (db) => see(db, 'purged/old-1')],
    list: [['owner'], list('purged')],
    create: [['owner'], (db, who) => purge(db, who, 'inBin-1')],
    update: [['owner'], (db) => updateDoc(doc(db, 'purged/old-1'), { done: true })],
    delete: [[], (db) => remove(db, 'purged/old-1')],
  },
  'turns': {
    get: [NEWS, (db) => see(db, 'turns/news')],
    list: [[], list('turns')],
    create: [['owner', 'editor'], (db) => put(db, 'turns/home', { at: now() })],
    update: [NEWS, (db) => put(db, 'turns/news', { at: now() })],
    delete: [[], (db) => remove(db, 'turns/news')],
  },
  'published': {
    get: [[...TEAM, 'member', 'gold', 'expired'], (db) => see(db, 'published/ride')],
    list: [[...TEAM, 'gold'], listFor('gold')],
    create: [NEWS, (db, who) => publish(db, who, 'secret')],
    update: [NEWS, (db, who) => publish(db, who, 'post')],
    delete: [NEWS, (db) => remove(db, 'published/post')],
  },
  'versions': {
    get: [TEAM, (db) => see(db, 'versions/first-home')],
    list: [TEAM, list('versions')],
    // Only together with publishing, which is `published` above.
    create: [[], async (db, who) => {
      const first = await getDoc(doc(as('owner'), 'versions/first-home'));
      return put(db, `versions/${'v'.repeat(20)}`, { ...first.data(), publishedAt: now(), publishedBy: who });
    }],
    update: [[], (db) => updateDoc(doc(db, 'versions/first-home'), { title: 'Never said' })],
    delete: [['owner'], (db) => remove(db, 'versions/left')],
  },
  'orders': {
    get: [EVERYONE, (db) => see(db, 'orders/bikes')],
    list: [[], list('orders')],
    create: [NEWS, (db) => put(db, 'orders/news', { section: 'news', ids: [] })],
    update: [['owner', 'editor'], (db) => updateDoc(doc(db, 'orders/bikes'), { ids: ['a', 'b'] })],
    delete: [[], (db) => remove(db, 'orders/bikes')],
  },
};

/** What has to be gone first, because writing to something that exists is an update. */
const CREATED_AGAIN = ['settings/visitors', 'settings/project', 'settings/forms', 'settings/rebuild', 'settings/emails', 'settings/emailTest'];

const photo = (audience: string, letter = 'a') => `media/${audience}/${letter.repeat(20)}.jpg`;
type OnFiles = [who: string[], request: (files: ReturnType<typeof storageAs>, who: string) => Promise<unknown>];
/** Everyone asked for a file of their own, except who is on the team and may not ask. */
const letterOf = (who: string) => String.fromCharCode(98 + EVERYONE.indexOf(who));
const jpeg = { contentType: 'image/jpeg' };
const STORAGE: Record<string, Record<keyof Row, OnFiles>> = {
  'media/{audience}': {
    get: [[...TEAM, 'member', 'gold', 'expired'], (files) => files.ref(photo('members')).getMetadata()],
    list: [TEAM, (files) => files.ref('media/public').listAll()],
    create: [['owner', 'editor', 'writer'], async (files, who) => files.ref(photo('public', letterOf(who))).put(new Uint8Array(9), jpeg)],
    update: [[], (files) => files.ref(photo('public')).updateMetadata({ contentType: 'text/html' })],
    delete: [['owner'], (files) => files.ref(photo('public')).delete()],
  },
};

const rules = (file: string) => readFileSync(new URL(`../${file}`, import.meta.url), 'utf8');
/** "team" for `match /team/{uid}`, and "settings/visitors" for a path without a variable at the end. */
const pathsIn = (file: string) =>
  [...rules(file).matchAll(/^\s*match \/(?!databases|b\/|\{document=\*\*\})(\S+)/gm)].map(([, path]) => path!.replace(/\/\{\w+\}$/, ''));

test('every collection, path and role in the rules is in this table', () => {
  assert.deepEqual(pathsIn('firestore.rules').toSorted(), Object.keys(DATABASE).toSorted());
  assert.deepEqual(pathsIn('storage.rules').toSorted(), Object.keys(STORAGE).toSorted());
  assert.deepEqual(Object.values(COLLECTIONS).toSorted(), [...new Set(Object.keys(DATABASE).map((path) => path.split('/')[0]))].toSorted());
  for (const role of Object.keys(ROLES)) assert.ok(TEAM.includes(role), role);
});

const person = (who: string) => (who === 'stranger' ? stranger() : as(who));
/** True when it works, false when the rules refuse it. Any other mistake is a mistake in the table. */
const works = async (request: Promise<unknown>): Promise<boolean> => {
  try {
    await request;
    return true;
  } catch (error) {
    await no(Promise.reject(error));
    return false;
  }
};

beforeEach(async () => {
  await withoutRules(async (db) => {
    await setDoc(doc(db, 'visitors/blocked'), { email: 'blocked@x.nl', audiences: {}, blocked: true, createdAt: now() });
    await setDoc(doc(db, 'blocked/old@x.nl'), { blockedAt: now() });
    await setDoc(doc(db, 'drafts/inBin-1'), { ...draftBy('editor', 'news'), deletedAt: now() });
    await setDoc(doc(db, 'purged/old-1'), { purgedAt: now(), purgedBy: 'owner', done: false });
    await setDoc(doc(db, 'versions/left'), { item: 'old-1' });
    await setDoc(doc(db, 'turns/news'), { at: now() });
    for (const who of EVERYONE.filter((one) => !['newsEditor', 'sly'].includes(one))) if (TEAM.includes(who)) await updateDoc(doc(db, 'team', who), { upload: { id: letterOf(who).repeat(20), audience: 'public', kind: 'jpg', at: now() } });
    await setDoc(doc(db, `media/${FILE}`), aboutFile('editor'));
    await setDoc(doc(db, `messages/${SENT}`), aMessage());
    for (const path of ['settings/rebuild', 'settings/emails', 'settings/emailTest', 'plugins/rebuild', 'usage/rebuild']) await setDoc(doc(db, path), {});
    await setDoc(doc(db, 'settings/emails'), { own: true });
    await setDoc(doc(db, 'plugins/email'), { workedAt: now() });
    await setDoc(doc(db, 'templates/password_en'), words('owner'));
    await setDoc(doc(db, `emails/${SENT}`), { takenAt: now() });
    await setDoc(doc(db, `emailTurns/${TURN}`), { request: SENT, createdAt: now() });
  });
  await clearPhotos();
  await storageWithoutRules(async (files) => {
    for (const audience of Object.values(ITEMS)) await files.ref(photo(audience)).put(new Uint8Array(9), jpeg);
  });
});

for (const [path, row] of Object.entries(DATABASE)) {
  for (const [action, [allowed, request]] of Object.entries(row)) {
    // Refusals change nothing, so those share one database. What works gets a new one each time.
    test(`${action} ${path}: nobody else`, async () => {
      if (action === 'create' && CREATED_AGAIN.includes(path)) await withoutRules((db) => remove(db, path));
      const others = EVERYONE.filter((who) => !allowed.includes(who));
      const letIn: string[] = [];
      for (const who of others) if (await works(request(person(who), who))) letIn.push(who);
      assert.deepEqual(letIn, []);
    });
    for (const who of allowed) {
      test(`${action} ${path}: ${who}`, async () => {
        if (action === 'create' && CREATED_AGAIN.includes(path)) await withoutRules((db) => remove(db, path));
        await request(person(who), who);
      });
    }
  }
}

for (const [path, row] of Object.entries(STORAGE)) {
  for (const [action, [allowed, request]] of Object.entries(row)) {
    test(`${action} ${path}: nobody else`, async () => {
      const others = EVERYONE.filter((who) => !allowed.includes(who));
      const letIn = await Promise.all(others.map(async (who) => ((await works(request(storageAs(who === 'stranger' ? null : who), who))) ? [who] : [])));
      assert.deepEqual(letIn.flat(), []);
    });
    for (const who of allowed) test(`${action} ${path}: ${who}`, async () => void (await request(storageAs(who), who)));
  }
}

test('what the rules don’t name is closed for everyone', async () => {
  for (const who of EVERYONE) {
    for (const path of ['keys/one', 'team/owner/notes/one', 'drafts/home/parts/one']) {
      await no(see(person(who), path));
      await no(put(person(who), path, { a: 1 }));
    }
    const files = storageAs(who === 'stranger' ? null : who);
    for (const path of ['one.jpg', `media/${'a'.repeat(20)}.jpg`]) {
      await no(files.ref(path).getMetadata());
      await no(Promise.resolve(files.ref(path).put(new Uint8Array(9), jpeg)));
    }
  }
});
