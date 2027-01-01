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
