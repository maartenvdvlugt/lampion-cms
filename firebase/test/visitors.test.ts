/** Members in the admin, and what is only for them, against the real security rules. */
import assert from 'node:assert/strict';
import { test, type TestContext } from 'node:test';
import { deleteDoc, doc, serverTimestamp, setDoc, Timestamp, writeBatch, type Firestore } from 'firebase/firestore';
import type { Draft, Published } from '../../packages/core/src/index.ts';
import { Page } from '../../packages/admin/src/editing.ts';
import { NotWhatWasChecked } from '../../packages/admin/src/store.ts';
import { decide, forget, saveSignUp, watchSignUp, watchVisitors, watchWaiting, type SignUp, type Visitor } from '../../packages/admin/src/visitors-data.ts';
import bikeShop from '../../examples/bike-shop/lampion.config.ts';
import { as, edited, no, put, read, see, setUp, withoutRules, yes } from './helpers.ts';

setUp();

const someone = (uid: string, status: Visitor['status']): Visitor => ({ uid, email: `${uid}@x.nl`, name: uid, status });
/** The first answer that fits. */
const first = <T>(t: TestContext, watch: (use: (found: T) => void) => () => void, fits: (found: T) => boolean = () => true) =>
  new Promise<T>((done) => {
    t.after(watch((found) => fits(found) && done(found)));
  });
const uids = (visitors: readonly Visitor[]) => visitors.map(({ uid, status }) => `${uid} ${status}`);
const seesRide = async (uid: string) => see(as(uid), 'published/ride').then(() => true, () => false);

test('an owner approves, switches off and forgets a visitor', async () => {
  const owner = as('owner');
  assert.equal(await seesRide('pending'), false);
  await yes(decide(owner, someone('pending', 'waiting'), true));
  assert.equal(await seesRide('pending'), true);
  await yes(decide(owner, someone('pending', 'member'), false));
  assert.equal(await seesRide('pending'), false);
  assert.ok(await read('blocked/pending@x.nl'));
  await yes(decide(owner, someone('pending', 'off'), true));
  assert.equal(await seesRide('pending'), true);
  assert.equal(await read('blocked/pending@x.nl'), undefined);
  await yes(decide(owner, someone('pending', 'member'), false));
  await yes(forget(owner, someone('pending', 'off')));
  assert.equal(await read('visitors/pending'), undefined);
  assert.equal(await read('blocked/pending@x.nl'), undefined);

  for (const who of ['editor', 'member', 'sly']) await no(decide(as(who), someone('gold', 'member'), false));
});

test('who waits, and who an owner decided about', async (t) => {
  const owner = as('owner');
  await decide(owner, someone('gold', 'member'), false);
  assert.deepEqual(uids(await first<Visitor[]>(t, (use) => watchWaiting(owner, use))), ['pending waiting']);
  const look = (find: string, count: number) =>
    first<[Visitor[], boolean]>(t, (use) => watchVisitors(owner, find, count, (all, hasMore) => use([all, hasMore])));
  const [all, hasMore] = await look('', 50);
  assert.deepEqual(uids(all), ['expired member', 'gold off', 'member member']);
  assert.equal(hasMore, false);
  assert.equal((await look('', 1))[1], true);
  assert.deepEqual(uids((await look(' GOL', 50))[0]), ['gold off']);
  assert.deepEqual((await look('old', 50))[0], []);
  // Someone who waits is found too, also when the list of requests is full.
  assert.deepEqual(uids((await look('pend', 50))[0]), ['pending waiting']);
});

test('between many requests, the one who waits longest comes first and everyone can be reached', async (t) => {
  await withoutRules(async (db) => {
    const batch = writeBatch(db);
    for (let i = 0; i < 120; i++) batch.set(doc(db, `visitors/flood-${i}`), { email: `a${i}@x.nl`, name: 'a', audiences: {}, blocked: false, createdAt: Timestamp.fromMillis(Date.now() + 60_000 + i) });
    await batch.commit();
  });
  const waiting = (count?: number) => first<Visitor[]>(t, (use) => watchWaiting(as('owner'), use, count));
  const some = await waiting();
  assert.equal(some.length, 100);
  assert.deepEqual(some.slice(0, 3).map(({ uid }) => uid), ['pending', 'flood-0', 'flood-1']);
  assert.equal((await waiting(201)).length, 121);
});

test('removing yourself does not get you past an owner who refuses you', async () => {
  const owner = as('owner');
  const record = (email: string) => ({ email, name: 'x', audiences: {}, blocked: false, createdAt: serverTimestamp() });
  // Gone just before the owner decides.
  await yes(deleteDoc(doc(as('pending'), 'visitors/pending')));
  await yes(decide(owner, someone('pending', 'waiting'), false));
  assert.equal((await read<{ blocked: boolean }>('visitors/pending')).blocked, true);
  const again = as('again', { email: 'pending@x.nl' });
  await no(setDoc(doc(again, 'visitors/again'), record('pending@x.nl')));

  // Gone, and already back as someone new.
  await withoutRules(async (db) => {
    await deleteDoc(doc(db, 'visitors/gold'));
    await setDoc(doc(db, 'visitors/gold2'), { ...record('gold@x.nl'), audiences: { gold: true } });
  });
  await yes(decide(owner, someone('gold', 'member'), false));
  const { blocked, audiences } = await read<{ blocked: boolean; audiences: object }>('visitors/gold2');
  assert.deepEqual([blocked, audiences], [true, {}]);
  assert.ok(await read('blocked/gold@x.nl'));

  // An owner only makes a record to refuse someone.
  const make = (wrong: object, block = true) => {
    const batch = writeBatch(owner);
    batch.set(doc(owner, 'visitors/made'), { ...record('made@x.nl'), blocked: true, ...wrong });
    if (block) batch.set(doc(owner, 'blocked/made@x.nl'), { blockedAt: serverTimestamp() });
    return batch.commit();
  };
  await no(make({}, false));
  for (const wrong of [{ blocked: false }, { audiences: { members: true } }, { more: 1 }]) await no(make(wrong));
  await yes(make({}));
});

test('an owner chooses who can sign up', async (t) => {
  const signUp = (db: Firestore, fits: (found: SignUp) => boolean) => first<SignUp>(t, (use) => watchSignUp(db, use), fits);
  for (const one of ['open', 'closed', 'approval'] as const) {
    await yes(saveSignUp(as('owner'), one));
    assert.equal(await signUp(as('owner'), (found) => found === one), one);
  }
  await no(saveSignUp(as('editor'), 'open'));
  // Without the setting nobody can.
  await withoutRules((db) => deleteDoc(doc(db, 'settings/visitors')));
  assert.equal(await signUp(as('owner'), (found) => found === 'closed'), 'closed');
});

// ---------- What is only for members ----------

const openPage = async (t: TestContext, name: string) => {
  const page = new Page(as('editor'), bikeShop, { id: name, type: name }, 'editor');
  t.after(page.watch());
  await until(page, () => page.state.loaded);
  return page;
};
const until = (page: Page, ready: () => boolean) =>
  new Promise<void>((done) => {
    if (ready()) return done();
    const stop = page.subscribe(() => ready() && (stop(), done()));
  });

test('an editor makes a page for members only, and for everyone again', async (t) => {
  const page = await openPage(t, 'home');
  page.change('fields.heading', 'Hi');
  page.change('audience', 'members');
  assert.equal(page.audience, 'members');
  assert.deepEqual(page.state.changes.map(({ path }) => path), ['fields.heading', 'audience']);
  await page.publish();
  assert.equal((await read<Published>('published/home')).audience, 'members');
  await no(see(as('nobody'), 'published/home'));
  await yes(see(as('member'), 'published/home'));
  await until(page, () => page.state.changes.length === 0);

  page.change('audience', 'public');
  await page.publish();
  await yes(see(as('nobody'), 'published/home'));
});

test('an old text that was for members never becomes public by itself', async (t) => {
  const page = await openPage(t, 'home');
  page.change('fields.heading', 'Between us');
  page.change('audience', 'members');
  await page.publish();
  const [old] = await page.history(1);
  page.change('fields.heading', 'Hello all');
  page.change('audience', 'public');
  await page.publish();
  await page.restore(old!.version);
  const draft = await read<Draft>('drafts/home');
  assert.deepEqual([draft.fields.heading, draft.audience], ['Between us', 'members']);
});

test('a page that became members-only does not become public again with one click', async (t) => {
  const page = await openPage(t, 'home');
  page.change('fields.heading', 'For all');
  await page.publish();
  page.change('audience', 'members');
  const closed = await page.publish();
  await until(page, () => page.state.version === closed);
  assert.equal(await page.canUndoPublishing(), false);
  await assert.rejects(page.undoPublishing(closed), NotWhatWasChecked);
  assert.equal((await read<Published>('published/home')).audience, 'members');

  // The other way around is possible: then the page is for members again.
  page.change('audience', 'public');
  const open = await page.publish();
  await page.undoPublishing(open);
  assert.equal((await read<Published>('published/home')).audience, 'members');
});

test('files that stay open when a page becomes members-only, and files that visitors would miss', async (t) => {
  const photo = (audience: string) => ({ source: 'upload', path: `media/${audience}/${'a'.repeat(20)}.jpg`, alt: 'A bike', decorative: false, width: 8, height: 6 });
  await put(as('editor'), 'drafts/home', await edited('home', 'editor', { fields: { heading: 'Hi', photo: photo('public') } }));
  const page = await openPage(t, 'home');
  assert.equal(page.state.hasOpenFiles, false);
  page.change('audience', 'members');
  assert.equal(page.state.hasOpenFiles, true);
  page.change('fields.photo', photo('members'));
  assert.equal(page.state.hasOpenFiles, false);
  page.change('audience', 'public');
  assert.deepEqual(page.state.problems.map(({ code }) => code), ['file-not-visible']);
});

test('a stored visitor with strange data is still shown', async (t) => {
  await withoutRules((db) => setDoc(doc(db, 'visitors/odd'), { email: 'odd@x.nl', name: 5, audiences: { x: true }, blocked: 'no' }));
  const found = await first<Visitor[]>(t, (use) => watchVisitors(as('owner'), 'odd', 5, use));
  assert.deepEqual(found, [{ uid: 'odd', email: 'odd@x.nl', name: '', status: 'member' }]);
});
