import { test } from 'node:test';
import { serverTimestamp, Timestamp } from 'firebase/firestore';
import { messageId } from '../../packages/core/src/index.ts';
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

const inAnHour = () => Timestamp.fromMillis(Date.now() + 3_600_000);
const ready = (more: object = {}) =>
  withoutRules(async (db) => {
    await put(db, 'plugins/email', { workedAt: serverTimestamp(), ...more });
    await put(db, 'settings/emails', { own: true });
  });
const place = (number: number) => `emails/${messageId(new Date(), number)}`;
const forPassword = { kind: 'password', email: 'a@x.nl', language: 'nl', page: 'https://x.nl/account', createdAt: serverTimestamp() };

test('own emails: only after one really went out, and only an owner switches them on', async () => {
  const on = { own: true, messagesTo: [] };
  await no(put(as('owner'), 'settings/emails', on));
  await withoutRules((db) => put(db, 'plugins/email', { problem: 'no-key', failedAt: serverTimestamp() }));
  await no(put(as('owner'), 'settings/emails', on));
  await yes(put(as('owner'), 'settings/emails', { own: false }));
  await ready();
  await no(put(as('editor'), 'settings/emails', on));
  await no(put(as('owner'), 'settings/emails', { own: 'yes' }));
  await yes(put(as('owner'), 'settings/emails', on));
});

test('own emails: anyone can ask for a new password, at most 30 an hour, and nobody can read it', async () => {
  const db = stranger();
  await no(put(db, place(1), forPassword));
  await ready();
  await no(put(db, 'emails/aaaaaaaaaaaaaaaaaaaaaaaa', forPassword));
  await no(put(db, place(30), forPassword));
  await no(put(db, `emails/${messageId(new Date(Date.now() - 3_600_000), 1)}`, forPassword));
  await no(put(db, place(1), { ...forPassword, subject: 'Buy this' }));
  await no(put(db, place(1), { ...forPassword, email: 'a'.repeat(255) }));
  await no(put(db, place(1), { ...forPassword, page: 'a'.repeat(2001) }));
  await no(put(db, place(1), { ...forPassword, createdAt: Timestamp.fromMillis(0) }));
  await yes(put(db, place(1), forPassword));
  await no(put(db, place(1), forPassword));
  await no(see(db, place(1)));
  await no(see(as('owner'), place(1)));
});

test('own emails: while they are broken or full, and when they are off, Firebase sends its own', async () => {
  for (const pause of ['brokenUntil', 'fullUntil']) {
    await ready({ [pause]: inAnHour() });
    await no(put(stranger(), place(2), forPassword));
  }
  await withoutRules((db) => put(db, 'settings/emails', { own: false }));
  await no(put(stranger(), place(2), forPassword));
  await ready({ brokenUntil: null, fullUntil: Timestamp.fromMillis(Date.now() - 1000) });
  await yes(put(stranger(), place(2), forPassword));
});

test('own emails: someone confirms only their own address, and only owners invite', async () => {
  await ready();
  const confirm = (uid: string) => ({ kind: 'confirm', uid, language: 'en', page: '', createdAt: serverTimestamp() });
  await no(put(stranger(), place(3), confirm('member')));
  await no(put(as('editor'), place(3), confirm('member')));
  await yes(put(as('member'), place(3), confirm('member')));
  await yes(see(as('member'), place(3)));

  const code = 'c'.repeat(24);
  const invite = (uid: string) => ({ kind: 'invite', uid, language: 'en', code, createdAt: serverTimestamp() });
  const test = (uid: string) => ({ kind: 'test', uid, language: 'en', name: 'invite', createdAt: serverTimestamp() });
  const name = `emails/${'i'.repeat(24)}`;
  for (const who of ['member', 'editor', 'sly']) {
    await no(put(as(who), name, invite(who)));
    await no(put(as(who), name, test(who)));
  }
  await no(put(as('owner'), name, invite('editor')));
  await no(put(as('owner'), name, { ...invite('owner'), email: 'other@x.nl' }));
  await no(put(as('owner'), name, { ...test('owner'), name: 'other' }));
  await yes(put(as('owner'), name, invite('owner')));
  await yes(put(as('owner'), `emails/${'t'.repeat(24)}`, test('owner')));
});

test('own emails: an owner writes the words, with a maximum and nothing else', async () => {
  const words = { subject: 'a', text: 'b', button: 'c', after: '', updatedAt: serverTimestamp(), updatedBy: 'owner' };
  const owner = as('owner');
  await no(put(as('editor'), 'templates/password_nl', { ...words, updatedBy: 'editor' }));
  for (const id of ['other_nl', 'password', 'password_', 'password_NL!', `password_${'nl-'.repeat(20)}be`]) await no(put(owner, `templates/${id}`, words));
  for (const wrong of [{ html: '<b>' }, { link: 'https://evil.example' }, { subject: 'a'.repeat(151) }, { text: 'a'.repeat(2001) }, { button: 7 }, { after: 'a'.repeat(1001) }, { updatedBy: 'editor' }]) {
    await no(put(owner, 'templates/password_nl', { ...words, ...wrong }));
  }
  await yes(put(owner, 'templates/password_nl-BE', words));
});
