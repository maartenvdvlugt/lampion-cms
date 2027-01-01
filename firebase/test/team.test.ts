/** The People screen and joining, against the real security rules. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { collection, getDocs } from 'firebase/firestore';
import { changeMember, invite, join, newCode, readInvite, withdraw, type Member } from '../../packages/admin/src/team.ts';
import { as, INVITE, no, put, read, see, setUp, withoutRules, yes } from './helpers.ts';

setUp();
const member = (uid: string, role = 'editor'): Member => ({ uid, role, email: `${uid}@x.nl`, name: uid });
const invites = async (): Promise<string[]> => {
  let found: string[] = [];
  await withoutRules(async (db) => {
    found = (await getDocs(collection(db, 'invites'))).docs.map((one) => one.id);
  });
  return found;
};

test('inviting: the newest invitation for an address is the only one that works', async () => {
  const made = await invite(as('owner'), ' New@X.nl ', 'editor');
  assert.equal(made.email, 'new@x.nl');
  assert.match(made.code, /^[A-Za-z0-9_-]{32}$/);
  assert.deepEqual(await invites(), [made.code]); // The one from the set-up is gone.

  const found = await readInvite(as('new'), made.code);
  assert.equal(found?.role, 'editor');
  await join(as('new'), { uid: 'new' }, found!, ' Ann ');
  assert.deepEqual(await read('team/new'), { role: 'editor', email: 'new@x.nl', name: 'Ann', inviteCode: made.code });
  assert.deepEqual(await invites(), []);
  await yes(see(as('new'), 'drafts/home'));
  assert.equal(await readInvite(as('new'), made.code), null);
});

test('an invitation for someone else, or one that was withdrawn, looks the same as none', async () => {
  assert.equal(await readInvite(as('pending'), INVITE), null);
  assert.equal(await readInvite(as('new', { email_verified: false }), INVITE), null);
  assert.equal(await readInvite(as('new'), newCode()), null);
  await withdraw(as('owner'), INVITE);
  assert.equal(await readInvite(as('new'), INVITE), null);
});

test('someone who is removed can not come back with a link that is still open', async () => {
  const made = await invite(as('owner'), 'editor@x.nl', 'owner');
  const open = await readInvite(as('editor'), made.code);
  await changeMember(as('owner'), 'owner', member('editor'), null);
  await no(see(as('editor'), 'drafts/home'));
  await no(join(as('editor'), { uid: 'editor' }, open!, 'Ed'));
  assert.deepEqual(await invites(), [INVITE]);
});

test('roles change at once, and not by an editor or for yourself', async () => {
  await changeMember(as('owner'), 'owner', member('editor'), 'owner');
  await yes(see(as('editor'), `invites/${INVITE}`));
  await changeMember(as('editor'), 'editor', member('owner', 'owner'), 'editor');
  await no(see(as('owner'), `invites/${INVITE}`));
  await no(changeMember(as('owner'), 'owner', member('editor', 'owner'), 'editor'));
  await no(changeMember(as('editor'), 'editor', member('editor', 'owner'), 'editor'));
  await no(invite(as('owner'), 'friend@x.nl', 'owner'));
  await no(put(as('owner'), 'settings/project', { plan: 'blaze', uploads: true }));
});
