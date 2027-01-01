import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { test } from 'node:test';
import { doc, serverTimestamp, Timestamp, writeBatch } from 'firebase/firestore';
import { askLoginEmail, emailDocuments, messageId, type EmailPlace, type EmailRequest } from '../../packages/core/src/index.ts';
import { as, askEmail, no, put, remove, see, setUp, stranger, withoutRules, yes } from './helpers.ts';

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
const resetRequest = { kind: 'password' as const, email: 'a@x.nl', language: 'nl', page: 'https://x.nl/account' };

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
  await no(askEmail(db, 1, resetRequest));
  await ready();
  await no(put(db, 'emails/aaaaaaaaaaaaaaaaaaaaaaaa', { ...resetRequest, turn: '0', createdAt: serverTimestamp() }));
  await no(askEmail(db, 30, resetRequest));
  await no(put(db, `emails/${messageId(new Date(Date.now() - 3_600_000), 1)}`, { ...resetRequest, turn: '0', createdAt: serverTimestamp() }));
  for (const wrong of [{ subject: 'Buy this' }, { page: 'a'.repeat(2001) }, { createdAt: Timestamp.fromMillis(0) }]) await no(askEmail(db, 1, resetRequest, 0, { emails: wrong }));
  await no(askEmail(db, 1, { ...resetRequest, email: 'a'.repeat(255) }));
  await yes(askEmail(db, 1, resetRequest));
  await no(askEmail(db, 1, { ...resetRequest, email: 'b@x.nl' }));
  await no(see(db, place(1)));
  await no(see(as('owner'), place(1)));
});

test('own emails: a fourth request for one person is refused right away, whoever asks', async () => {
  await ready();
  const db = stranger();
  // Without a turn, with the one of someone else, or with capitals to look like someone else.
  await no(put(db, place(1), { ...resetRequest, turn: '0', createdAt: serverTimestamp() }));
  await no(askEmail(db, 1, resetRequest, 0, { emails: { email: 'other@x.nl' } }));
  await no(askEmail(db, 1, { ...resetRequest, email: 'A@x.nl' }));
  await no(askEmail(db, 1, resetRequest, 3));
  await no(askEmail(db, 1, resetRequest, 0, { emails: { turn: '1' } }));
  // A turn of someone else, alone or next to a real request, would keep our own email from them.
  const [hour] = messageId(new Date(), 0).split('-');
  const other = createHash('sha256').update('password other@x.nl').digest('hex');
  const take = { request: messageId(new Date(), 1), createdAt: serverTimestamp() };
  await no(put(db, `emailTurns/${hour}-${other}-0`, take));
  const batch = writeBatch(db);
  const mine = createHash('sha256').update('password a@x.nl').digest('hex');
  batch.set(doc(db, place(1)), { ...resetRequest, turn: '0', createdAt: serverTimestamp() });
  for (const person of [mine, other]) batch.set(doc(db, `emailTurns/${hour}-${person}-0`), take);
  await no(batch.commit());
  for (const wrong of [{ request: messageId(new Date(), 2) }, { more: 1 }, { createdAt: Timestamp.fromMillis(0) }]) await no(askEmail(db, 1, resetRequest, 0, { emailTurns: wrong }));

  for (const turn of [0, 1, 2]) {
    await yes(askEmail(db, turn, resetRequest, turn));
    await no(askEmail(db, 10, resetRequest, turn));
  }
  // Also after the plug-in took what was asked.
  await withoutRules((all) => put(all, place(0), { takenAt: serverTimestamp() }));
  await no(askEmail(db, 0, resetRequest, 0));
  // Nobody else notices.
  await yes(askEmail(db, 11, { ...resetRequest, email: 'other@x.nl' }));
});

test('own emails: who asks hears that there is no turn left, so Firebase can send its own', async () => {
  await ready();
  const store = (who: string) => (place: EmailPlace, request: EmailRequest) => {
    const db = as(who);
    const batch = writeBatch(db);
    for (const [name, { id, data }] of Object.entries(emailDocuments(place, request))) batch.set(doc(db, name, id), { ...data, createdAt: serverTimestamp() });
    return batch.commit();
  };
  for (const turn of [0, 1]) {
    await yes(askEmail(stranger(), turn, resetRequest, turn));
    await withoutRules((db) => remove(db, place(turn)));
  }
  assert.equal(await askLoginEmail({ ...resetRequest, email: 'A@x.nl' }, store('member')), true);
  for (const turn of [0, 1, 2]) {
    await withoutRules((db) => remove(db, place(turn)));
    await yes(askEmail(stranger(), turn, { ...resetRequest, email: 'c@x.nl' }, turn));
  }
  assert.equal(await askLoginEmail({ ...resetRequest, email: 'C@x.nl' }, store('member')), false);
});

test('own emails: while they are broken or full, and when they are off, Firebase sends its own', async () => {
  for (const pause of ['brokenUntil', 'fullUntil']) {
    await ready({ [pause]: inAnHour() });
    await no(askEmail(stranger(), 2, resetRequest));
  }
  await withoutRules((db) => put(db, 'settings/emails', { own: false }));
  await no(askEmail(stranger(), 2, resetRequest));
  await ready({ brokenUntil: null, fullUntil: Timestamp.fromMillis(Date.now() - 1000) });
  await yes(askEmail(stranger(), 2, resetRequest));
});

test('own emails: someone confirms only their own address, and only owners invite', async () => {
  await ready();
  const confirm = (uid: string) => ({ kind: 'confirm' as const, uid, language: 'en', page: '' });
  await no(askEmail(stranger(), 3, confirm('member')));
  await no(askEmail(as('editor'), 3, confirm('member')));
  await yes(askEmail(as('member'), 3, confirm('member')));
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
