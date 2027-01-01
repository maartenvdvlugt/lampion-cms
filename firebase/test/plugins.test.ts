import { test } from 'node:test';
import { serverTimestamp, Timestamp } from 'firebase/firestore';
import { as, no, put, see, setUp, stranger, withoutRules, yes } from './helpers.ts';

setUp();

test('only an owner can ask to build the website again, and only that', async () => {
  const askedAt = serverTimestamp();
  for (const db of [stranger(), as('member'), as('editor'), as('sly')]) await no(put(db, 'settings/rebuild', { askedAt }));
  await no(put(as('owner'), 'settings/rebuild', { askedAt: Timestamp.fromMillis(0) }));
  await no(put(as('owner'), 'settings/rebuild', { askedAt, address: 'https://evil.example' }));
  await yes(put(as('owner'), 'settings/rebuild', { askedAt }));
});

test('only a plug-in says whether it works, and only owners read it', async () => {
  await withoutRules((db) => put(db, 'plugins/rebuild', { problem: null }));
  await withoutRules((db) => put(db, 'usage/rebuild', { last: null }));
  for (const db of [stranger(), as('member'), as('editor')]) await no(see(db, 'plugins/rebuild'));
  await yes(see(as('owner'), 'plugins/rebuild'));
  for (const path of ['plugins/rebuild', 'usage/rebuild']) await no(put(as('owner'), path, { problem: null }));
  await no(see(as('owner'), 'usage/rebuild'));
});

test('an owner asks for a test email to themselves, and chooses at most five people for messages', async () => {
  const askedAt = serverTimestamp();
  const owner = as('owner');
  await no(put(owner, 'settings/emailTest', { askedAt, by: 'editor' }));
  await no(put(owner, 'settings/emailTest', { askedAt, by: 'owner', to: 'someone@else.example' }));
  await no(put(owner, 'settings/emailTest', { askedAt: Timestamp.fromMillis(0), by: 'owner' }));
  await yes(put(owner, 'settings/emailTest', { askedAt, by: 'owner' }));

  await no(put(as('editor'), 'settings/emails', { messagesTo: ['editor'] }));
  await no(put(owner, 'settings/emails', { messagesTo: ['a', 'b', 'c', 'd', 'e', 'f'] }));
  await no(put(owner, 'settings/emails', { messagesTo: 'owner' }));
  await no(put(owner, 'settings/emails', { messagesTo: [], from: 'x@evil.example' }));
  await yes(put(owner, 'settings/emails', { messagesTo: ['owner', 'editor'] }));
});
