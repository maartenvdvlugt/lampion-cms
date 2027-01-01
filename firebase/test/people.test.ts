import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { collection, deleteField, doc, getDocs, query, updateDoc, where, writeBatch } from 'firebase/firestore';
import { RIGHTS, ROLES } from '../../packages/core/src/index.ts';
import {
  as, draftBy, inDays, INVITE, join, manage, no, now, put, read, remove, see, setUp, stranger, TEAM, withoutRules, yes,
} from './helpers.ts';

setUp();
const CODE2 = 'z'.repeat(20);

test('a login alone opens nothing', async () => {
  for (const db of [stranger(), as('nobody'), as('pending'), as('member')]) {
    for (const path of ['team/owner', `invites/${INVITE}`, 'roles/writer', 'settings/project', 'visitors/gold', 'drafts/home', 'versions/first-home', 'media/x', 'anything/else']) {
      await no(see(db, path));
    }
    for (const name of ['team', 'invites', 'roles', 'settings', 'visitors', 'drafts', 'published', 'versions', 'orders', 'messages', 'media', 'anything']) {
      await no(getDocs(collection(db, name)));
    }
    await no(put(db, 'drafts/x-1', draftBy('nobody', 'news')));
    await no(put(db, 'settings/project', { plan: 'blaze', uploads: true }));
    await no(put(db, 'anything/else', { a: 1 }));
  }
});

test('nobody joins the team without an invitation', async () => {
  for (const [uid, token] of [['member', {}], ['nobody', {}], ['x', { email: undefined, email_verified: undefined }]] as const) {
    const db = as(uid, token);
    await no(put(db, `team/${uid}`, { role: 'owner', email: `${uid}@x.nl` }));
    await no(put(db, `team/${uid}`, { role: 'owner', email: `${uid}@x.nl`, inviteCode: INVITE }));
    await no(join(db, uid));
    await no(join(db, uid, { email: 'new@x.nl' }));
  }
});

test('an invitation only works as it was written', async () => {
  const db = as('new');
  await no(join(db, 'new', { role: 'owner' }));
  await no(join(db, 'new', { email: 'other@x.nl' }));
  await no(join(db, 'new', { extra: true }));
  await no(join(db, 'new', { name: 'x'.repeat(101) }));
  await no(join(db, 'new', { inviteCode: CODE2 }));
  await no(join(db, 'new', {}, false)); // Must be used up.
  await no(join(db, 'someoneElse', { email: 'new@x.nl' }));
  await no(join(as('new', { email_verified: false }), 'new'));
  await withoutRules((all) => updateDoc(doc(all, 'invites', INVITE), { expiresAt: inDays(-1) }));
  await no(join(db, 'new'));
  await withoutRules((all) => updateDoc(doc(all, 'invites', INVITE), { expiresAt: inDays(1), role: 'boss' }));
  await no(join(db, 'new', { role: 'boss' })); // A role that doesn't exist.
});

test('only the person who is invited can look at an invitation, and can not find others', async () => {
  await yes(see(as('new'), `invites/${INVITE}`));
  await no(see(as('new', { email_verified: false }), `invites/${INVITE}`));
  await no(see(as('someoneElse'), `invites/${INVITE}`));
  await no(see(as('new'), `invites/${CODE2}`));
  await no(getDocs(collection(as('new'), 'invites')));
  await no(getDocs(query(collection(as('new'), 'invites'), where('email', '==', 'new@x.nl'))));
});

test('an invitation works once, whatever the capitals in the address', async () => {
  const db = as('new', { email: 'New@X.nl' });
  await yes(join(db, 'new', { name: 'New' }));
  await yes(see(db, 'drafts/home'));
  await yes(manage(as('owner'), 'owner', 'new', null));
  await no(see(db, 'drafts/home'));
  await no(join(db, 'new'));
});

test('someone on the team can not use an invitation to get a higher role', async () => {
  await withoutRules((all) => put(all, `invites/${CODE2}`, { email: 'editor@x.nl', role: 'owner', expiresAt: inDays(1) }));
  await no(join(as('editor'), 'editor', { role: 'owner', inviteCode: CODE2 }));
});

test('nobody raises their own role', async () => {
  for (const uid of Object.keys(TEAM)) {
    const db = as(uid);
    await no(updateDoc(doc(db, 'team', uid), { role: uid === 'editor' ? 'writer' : 'editor' }));
    await no(updateDoc(doc(db, 'team', uid), { role: deleteField() }));
    await no(updateDoc(doc(db, 'team', uid), { name: 'x', role: 'writer2' }));
    await no(updateDoc(doc(db, 'team', uid), { email: 'other@x.nl' }));
    await no(remove(db, `team/${uid}`));
    await no(put(db, 'roles/writer', { rights: ['content.publish'] }));
    await no(put(db, 'roles/owner', { rights: [] }));
    await yes(updateDoc(doc(db, 'team', uid), { name: 'New name' }));
    await no(updateDoc(doc(db, 'team', uid), { name: 'x'.repeat(101) }));
    for (const language of ['nl', 'pt-BR']) await yes(updateDoc(doc(db, 'team', uid), { language }));
    for (const language of ['', 'Dutch', '../x', 7, `nl${'-aaaaaaaa'.repeat(5)}`]) await no(updateDoc(doc(db, 'team', uid), { language }));
  }
});

test('only owners manage the team, whatever rights a custom role has', async () => {
  for (const uid of ['editor', 'writer', 'newsEditor', 'sly']) {
    const db = as(uid);
    await no(getDocs(collection(db, 'team')));
    await no(see(db, `invites/${INVITE}`));
    await no(updateDoc(doc(db, 'team/owner'), { role: 'editor' }));
    await no(remove(db, 'team/owner'));
    await no(manage(db, uid, 'owner', null));
    await no(manage(db, uid, uid, 'owner'));
    await no(remove(db, `invites/${INVITE}`));
    await no(put(db, `invites/${CODE2}`, { email: 'a@b.nl', role: 'owner', expiresAt: inDays(1) }));
  }
  const db = as('owner');
  await yes(getDocs(collection(db, 'team')));
  await no(manage(db, 'owner', 'editor', 'boss'));
  await no(updateDoc(doc(db, 'team/editor'), { name: 'Not yours to change' }));
  await yes(manage(db, 'owner', 'editor', 'owner'));
  await yes(manage(db, 'owner', 'owner2', null));
  // Without the time in their own record, two owners could remove each other at once.
  await no(remove(db, 'team/editor'));
  await no(updateDoc(doc(db, 'team/editor'), { role: 'editor' }));
  await no(updateDoc(doc(db, 'team/owner'), { managedTeamAt: inDays(1) }));
  await no(updateDoc(doc(db, 'team/owner'), { managedTeamAt: now(), role: 'editor' }));
  await no(updateDoc(doc(db, 'team/editor'), { managedTeamAt: now() }));
  const batch = writeBatch(db);
  batch.update(doc(db, 'team/editor'), { role: 'editor', email: 'other@x.nl' });
  batch.update(doc(db, 'team/owner'), { managedTeamAt: now() });
  await no(batch.commit());
  await no(put(db, 'team/friend', { role: 'owner', email: 'friend@x.nl' }));
});

test('owners can only make safe invitations', async () => {
  const db = as('owner');
  const invite = { email: 'a@b.nl', role: 'owner', expiresAt: inDays(1) };
  await no(put(db, 'invites/short', invite));
  await no(put(db, `invites/${CODE2}`, { ...invite, email: 'A@b.nl' }));
  await no(put(db, `invites/${CODE2}`, { ...invite, email: `${'a'.repeat(320)}@b.nl` }));
  await no(put(db, `invites/${CODE2}`, { ...invite, role: 'boss' }));
  await no(put(db, `invites/${CODE2}`, { ...invite, expiresAt: inDays(8) }));
  await no(put(db, `invites/${CODE2}`, { ...invite, expiresAt: inDays(-1) }));
  await no(put(db, `invites/${CODE2}`, { ...invite, extra: 1 }));
  await yes(put(db, `invites/${CODE2}`, invite));
  await no(updateDoc(doc(db, 'invites', CODE2), { role: 'editor' }));
  await yes(remove(db, `invites/${CODE2}`));
});

// A list that is already open on a screen is not covered: the emulator keeps it open.
// That has to be tested in a real Firebase project, and the admin must close itself.
test('removing someone works at once for everything they do next', async () => {
  const db = as('editor');
  await yes(getDocs(collection(db, 'drafts')));
  await yes(manage(as('owner'), 'owner', 'editor', null));
  await no(see(db, 'drafts/home'));
  await no(getDocs(collection(db, 'drafts')));
  await no(put(db, 'drafts/x-1', draftBy('editor', 'news')));
});

test('one owner always remains when two remove each other at the same time', async () => {
  for (const role of [null, null, null, 'editor', 'editor']) {
    await withoutRules(async (all) => {
      for (const uid of ['owner', 'owner2']) await put(all, `team/${uid}`, { role: 'owner', email: `${uid}@x.nl` });
    });
    const results = await Promise.allSettled([
      manage(as('owner'), 'owner', 'owner2', role),
      manage(as('owner2'), 'owner2', 'owner', role),
    ]);
    const roles = [await read<{ role: string }>('team/owner'), await read<{ role: string }>('team/owner2')];
    assert.ok(roles.some((member) => member?.role === 'owner'), JSON.stringify({ results, roles }));
  }
});

test('settings: owners only, and only known values', async () => {
  const db = as('owner');
  for (const uid of ['editor', 'writer', 'sly', 'member']) {
    await no(put(as(uid), 'settings/visitors', { signup: 'open' }));
    await no(put(as(uid), 'settings/project', { plan: 'blaze', uploads: true }));
  }
  await yes(put(db, 'settings/visitors', { signup: 'open' }));
  await no(put(db, 'settings/visitors', { signup: 'everyone' }));
  await no(put(db, 'settings/visitors', { signup: 'open', extra: 1 }));
  await yes(put(db, 'settings/project', { plan: 'blaze', uploads: true }));
  await yes(put(db, 'settings/project', { plan: 'spark', uploads: false }));
  await no(put(db, 'settings/project', { plan: 'spark', uploads: true }));
  await no(put(db, 'settings/project', { plan: 'gold', uploads: false }));
  await no(put(db, 'settings/project', { plan: 'blaze', uploads: 'yes' }));
  await no(put(db, 'settings/project', { plan: 'blaze', uploads: true, extra: 1 }));
  await no(put(db, 'settings/other', { a: 1 }));
  await no(remove(db, 'settings/visitors'));
  await yes(see(stranger(), 'settings/visitors'));
  await yes(see(as('editor'), 'settings/project'));
});

const signUp = (uid: string, change: object = {}, token = {}) =>
  put(as(uid, token), `visitors/${uid}`, {
    email: `${uid}@x.nl`, name: uid, audiences: {}, blocked: false, createdAt: now(), ...change,
  });
const MEMBER = { audiences: { members: true } };
/** Blocks or lets in again the way the admin does. */
const setBlocked = (by: string, uid: string, blocked: boolean, change: object = { audiences: {} }) => {
  const db = as(by);
  const batch = writeBatch(db);
  batch.update(doc(db, `visitors/${uid}`), { blocked, ...change });
  const address = doc(db, `blocked/${uid}@x.nl`);
  if (blocked) batch.set(address, { blockedAt: now() });
  else batch.delete(address);
  return batch.commit();
};

test('visitors: an owner approves them, and nobody lets themselves in', async () => {
  await no(signUp('ann', MEMBER));
  await no(signUp('ann', { email: 'owner@x.nl' }));
  await no(signUp('ann', { role: 'owner' }));
  await no(signUp('ann', { name: { a: 1 } }));
  await no(signUp('ann', { blocked: 'no' }));
  await no(signUp('ann', { createdAt: new Date(0) }));
  await no(signUp('ann', {}, { email_verified: false }));
  await no(put(as('ann'), 'visitors/bob', { email: 'ann@x.nl', audiences: {}, blocked: false, createdAt: now() }));
  await yes(signUp('ann'));
  const own = doc(as('ann'), 'visitors/ann');
  await no(updateDoc(own, MEMBER));
  await no(updateDoc(own, { name: 'Ann', blocked: true }));
  await yes(updateDoc(own, { name: 'Ann' }));
  await no(updateDoc(own, { name: 'x'.repeat(101) }));
  await no(updateDoc(doc(as('member'), 'visitors/ann'), { name: 'Silly' }));
  await no(see(as('ann'), 'published/ride'));
  for (const uid of ['editor', 'writer', 'sly', 'member']) await no(updateDoc(doc(as(uid), 'visitors/ann'), MEMBER));
  await yes(updateDoc(doc(as('owner'), 'visitors/ann'), MEMBER));
  await yes(see(as('ann'), 'published/ride'));
  await no(updateDoc(doc(as('owner'), 'visitors/ann'), { email: 'x@x.nl' }));
  await no(updateDoc(doc(as('owner'), 'visitors/ann'), { audiences: 'members' }));
  await no(updateDoc(doc(as('owner'), 'visitors/ann'), { blocked: 'yes' }));
  await no(updateDoc(doc(as('owner'), 'visitors/ann'), { blocked: 'yes', audiences: {} }));
});

test('visitors: open sign-up gives the members pass and nothing more', async () => {
  await yes(put(as('owner'), 'settings/visitors', { signup: 'open' }));
  await no(signUp('ann', { audiences: { gold: true } }));
  await no(signUp('ann', { audiences: { members: true, gold: true } }));
  await no(signUp('ann', MEMBER, { email_verified: false }));
  await yes(signUp('ann', MEMBER));
});

test('visitors: no sign-up when it is closed or was never switched on', async () => {
  await yes(put(as('owner'), 'settings/visitors', { signup: 'closed' }));
  await no(signUp('ann'));
  await withoutRules((all) => remove(all, 'settings/visitors'));
  await no(signUp('ann'));
});

test('visitors: signing up again does not undo a block', async () => {
  await yes(put(as('owner'), 'settings/visitors', { signup: 'open' }));
  await no(setBlocked('owner', 'member', true, {})); // Blocked with a pass makes no sense.
  await no(updateDoc(doc(as('owner'), 'visitors/member'), { blocked: true, audiences: {} })); // Without the address.
  await yes(setBlocked('owner', 'member', true));
  await no(see(as('member'), 'published/ride'));
  await no(remove(as('member'), 'visitors/member'));
  await no(signUp('member', MEMBER));
  await no(updateDoc(doc(as('member'), 'visitors/member'), { blocked: false }));
  // They delete their login at Firebase and make a new one, with the same address.
  const again = { email: 'Member@x.nl' };
  await no(signUp('fresh', { email: 'member@x.nl', ...MEMBER }, again));
  await no(signUp('fresh', { email: 'member@x.nl' }, again));
  await no(updateDoc(doc(as('owner'), 'visitors/member'), { blocked: false }));
  await no(remove(as('owner'), 'visitors/member'));
  await yes(setBlocked('owner', 'member', false, MEMBER));
  await yes(see(as('member'), 'published/ride'));
  await yes(signUp('fresh', { email: 'member@x.nl' }, again));
});

test('visitors: an address that could not be blocked is refused', async () => {
  await no(signUp('ann', { email: 'a/b@x.nl' }, { email: 'a/b@x.nl' }));
});

test('visitors: an owner deletes a blocked one together with the block', async () => {
  await yes(setBlocked('owner', 'member', true));
  const db = as('owner');
  const batch = writeBatch(db);
  batch.delete(doc(db, 'visitors/member'));
  batch.delete(doc(db, 'blocked/member@x.nl'));
  await yes(batch.commit());
  await yes(remove(db, 'visitors/gold'));
  await no(remove(as('editor'), 'visitors/pending'));
});

test('the list of blocked addresses is only for who manages visitors', async () => {
  await yes(setBlocked('owner', 'member', true));
  for (const uid of ['editor', 'sly', 'member', 'gold']) {
    await no(see(as(uid), 'blocked/member@x.nl'));
    await no(remove(as(uid), 'blocked/member@x.nl'));
    await no(put(as(uid), 'blocked/gold@x.nl', { blockedAt: now() }));
  }
  await no(see(stranger(), 'blocked/member@x.nl'));
  await no(put(as('owner'), 'blocked/gold@x.nl', { blockedAt: now(), why: 'x' }));
  await no(put(as('owner'), 'blocked/gold@x.nl', { blockedAt: new Date(0) }));
  await yes(see(as('owner'), 'blocked/member@x.nl'));
});

test('visitors: they can delete their own record, and no one else’s', async () => {
  await no(remove(as('member'), 'visitors/gold'));
  await yes(remove(as('member'), 'visitors/member'));
});

test('someone who leaves the team keeps their access as a visitor', async () => {
  await withoutRules((all) => put(all, 'visitors/new', { email: 'new@x.nl', audiences: { members: true }, blocked: false }));
  await yes(join(as('new'), 'new'));
  await yes(manage(as('owner'), 'owner', 'new', null));
  await no(see(as('new'), 'drafts/home'));
  await yes(see(as('new'), 'published/ride'));
});

test('the rights in the rules and in packages/core are the same', () => {
  const rules = (file: string) => readFileSync(new URL(`../${file}`, import.meta.url), 'utf8');
  const listFor = (text: string, role: string) =>
    [...(new RegExp(`role == '${role}'\\s*\\?\\s*\\[([^\\]]*)\\]`).exec(text)?.[1] ?? '').matchAll(/'([^']+)'/g)].map((match) => match[1]);
  for (const role of ['owner', 'editor'] as const) {
    assert.deepEqual(listFor(rules('firestore.rules'), role), [...ROLES[role]]);
    // The photo rules only need the rights for content.
    const forPhotos = ROLES[role].filter((right) => ['content.edit', 'content.purge'].includes(right));
    assert.deepEqual(listFor(rules('storage.rules'), role), forPhotos);
  }
  assert.equal(RIGHTS.length, 6);
});
