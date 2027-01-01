import assert from 'node:assert/strict';
import { before, beforeEach, test } from 'node:test';
import { getAuth } from 'firebase-admin/auth';
import { FieldValue, Timestamp } from 'firebase-admin/firestore';
import { messageId } from '@lampion-cms/core';
import { LOGIN_LIMIT, sendOwnEmail, type OwnEmailWork } from '../../packages/plugins/src/own-emails.ts';
import { app, db, empty, read, service, workWith } from './helpers.ts';

/** The real one, in Firebase's test version. */
const auth = getAuth(app);
const key = 'secret-key-123';
const admin = 'https://admin.example.com';
const work = (fetch: typeof globalThis.fetch, more: Partial<OwnEmailWork> = {}): OwnEmailWork => ({ ...workWith({ key, fetch }), auth, admin, ...more });

before(async () => {
  for (const [uid, email, emailVerified] of [['noor', 'noor@example.com', true], ['new', 'new@example.com', false], ['off', 'off@example.com', true]] as const) {
    await auth.deleteUser(uid).catch(() => {});
    await auth.createUser({ uid, email, emailVerified, disabled: uid === 'off' });
  }
});
let count = 0;
beforeEach(async () => {
  await empty();
  await db.doc('settings/emails').set({ own: true });
  await db.doc('team/noor').set({ role: 'owner', email: 'noor@example.com' });
  await db.doc('team/new').set({ role: 'editor', email: 'new@example.com' });
});
async function ask(fetch: typeof globalThis.fetch, asked: object, more: Partial<OwnEmailWork> = {}): Promise<boolean> {
  const place = db.doc(`emails/${messageId(new Date(), count++ % 30)}${'x'.repeat(count)}`);
  await place.set({ createdAt: FieldValue.serverTimestamp(), ...asked });
  return sendOwnEmail(work(fetch, more), place);
}
const password = { kind: 'password', email: 'noor@example.com', language: 'nl', page: '' };
const linkIn = (body: Record<string, unknown>) => new URL(/https?:\/\/\S+/.exec(String(body.text))![0]);

test('own emails: a new password, in the words of the website, only to the address of the login', async () => {
  const { sent, fetch } = service();
  assert.ok(await ask(fetch, { ...password, email: 'NOOR@example.com' }));
  await db.doc('templates/password_nl').set({ subject: 'Hoi\nBcc: x', text: 'Klik <b>hier</b>', button: 'Ga "verder"', after: '', html: '<script>' });
  assert.ok(await ask(fetch, { ...password, page: 'https://admin.example.com/#/people', subject: 'Buy this', to: 'x@evil.example' }));
  const [standard, own] = sent.map(({ body }) => body);
  assert.deepEqual(standard!.to, ['noor@example.com']);
  assert.equal(standard!.subject, 'Kies een nieuw wachtwoord');
  assert.equal(linkIn(standard!).searchParams.get('mode'), 'resetPassword');
  assert.equal(linkIn(standard!).searchParams.get('lang'), 'nl');
  assert.deepEqual(own!.to, ['noor@example.com']);
  assert.equal(own!.subject, 'Hoi Bcc: x');
  assert.match(String(own!.html), /Klik &lt;b&gt;hier&lt;\/b&gt;/);
  assert.match(String(own!.html), /Ga &quot;verder&quot;<\/a>/);
  assert.ok(!String(own!.html).toLowerCase().includes('<b>'));
  assert.equal(linkIn(own!).searchParams.get('continueUrl'), 'https://admin.example.com/#/people');
  assert.equal((await read('plugins/email'))?.problem, null);
});

test('own emails: a stranger learns nothing, and nobody else gets an email', async () => {
  const { sent, fetch } = service();
  // A made-up language stops nothing.
  assert.ok(await ask(fetch, { ...password, language: 'nl-ab-cd-ef' }));
  sent.pop();
  await db.doc('plugins/email').delete();
  await db.recursiveDelete(db.collection('emails'));
  for (const email of ['nobody@example.com', 'off@example.com', 'noor@example.com\nBcc: x@evil.example', 7]) {
    assert.equal(await ask(fetch, { ...password, email }), false);
  }
  assert.equal(await ask(fetch, { kind: 'confirm', uid: 'noor', language: 'en', page: '' }), false); // Confirmed already.
  assert.equal(await ask(fetch, { kind: 'other', uid: 'noor' }), false);
  assert.equal(sent.length, 0);
  // The address is gone from the database right away.
  const stored = (await db.collection('emails').get()).docs.map((one) => one.data());
  assert.equal(stored.length, 6);
  assert.doesNotMatch(JSON.stringify(stored), /example/);
  assert.equal(await read('plugins/email'), undefined);

  await db.doc('settings/emails').set({ own: false });
  assert.equal(await ask(fetch, password), false);
  assert.equal(sent.length, 0);
});

test('own emails: the button never leads to another website', async () => {
  const { sent, fetch } = service();
  for (const page of ['https://evil.example/x', 'https://admin.example.com@evil.example', 'javascript:alert(1)', '//evil.example']) {
    await ask(fetch, { kind: 'confirm', uid: 'new', language: 'en', page }, {});
    await db.doc('usage/login-emails').delete();
  }
  assert.equal(sent.length, 4);
  for (const { body } of sent) {
    assert.deepEqual(body.to, ['new@example.com']);
    assert.equal(body.subject, 'Confirm your email address');
    assert.doesNotMatch(JSON.stringify(body), /evil|javascript/);
  }
});

test('own emails: what the rules accepted goes out, and when a day is full Firebase takes over', async () => {
  const { sent, fetch } = service();
  // The rules count per person. Here a refusal would be too late: nobody hears about it.
  for (let i = 0; i < 4; i++) assert.ok(await ask(fetch, password));
  assert.equal((await read('plugins/email'))?.fullUntil, undefined);
  const hour = Math.floor(Date.now() / 3_600_000);
  const used = (inDay: number) => db.doc('usage/login-emails').set({ hour, inHour: 10, day: Math.floor(hour / 24), inDay, events: [] });
  await used(LOGIN_LIMIT.fullFrom! - 1);
  assert.ok(await ask(fetch, password));
  assert.ok((await read('plugins/email'))?.fullUntil.toMillis() > Date.now());
  // Accepted just before that.
  assert.ok(await ask(fetch, password));
  await used(LOGIN_LIMIT.day);
  assert.equal(await ask(fetch, password), false);
  assert.equal(sent.length, 6);
});

test('own emails: an invitation only from who is an owner now, and only to who it is for', async () => {
  const { sent, fetch } = service();
  const code = 'c'.repeat(24);
  const invite = { kind: 'invite', uid: 'noor', language: 'nl', code };
  await db.doc(`invites/${code}`).set({ email: 'friend+x@example.com', role: 'editor', expiresAt: Timestamp.fromMillis(Date.now() + 1000_000) });
  assert.ok(await ask(fetch, { ...invite, email: 'x@evil.example' }));
  assert.deepEqual(sent[0]!.body.to, ['friend+x@example.com']);
  assert.equal(linkIn(sent[0]!.body).href, `${admin}/#/join/${code}/friend%2Bx%40example.com`);
  for (const wrong of [{ uid: 'new' }, { uid: 'gone' }, { uid: null }, { code: 'd'.repeat(24) }, { code: '../team/noor' }]) {
    assert.equal(await ask(fetch, { ...invite, ...wrong }), false);
  }
  await db.doc(`invites/${code}`).update({ expiresAt: Timestamp.fromMillis(Date.now() - 1000) });
  assert.equal(await ask(fetch, invite), false);
  assert.equal(sent.length, 1);
});

test('own emails: when the service fails, Firebase takes over until a test works', async (t) => {
  t.mock.method(console, 'error', () => {});
  assert.equal(await ask(service(401).fetch, password), false);
  const broken = await read('plugins/email');
  assert.equal(broken?.problem, 'refused');
  assert.ok(broken?.brokenUntil.toMillis() > Date.now());
  const { sent, fetch } = service();
  const place = db.doc('emails/one');
  await place.set({ kind: 'test', uid: 'noor', language: 'en', name: 'invite', createdAt: Timestamp.now() });
  assert.ok(await sendOwnEmail(work(fetch), place));
  // Firebase can report it twice.
  assert.equal(await sendOwnEmail(work(fetch), place), false);
  assert.equal(sent.length, 1);
  assert.equal(linkIn(sent[0]!.body).origin, 'https://kadecycles.example');
  assert.equal((await read('plugins/email'))?.brokenUntil, null);
  assert.deepEqual(Object.keys((await read('emails/one'))!).toSorted(), ['createdAt', 'problem', 'takenAt', 'uid']);
});

test('own emails: when Firebase makes no link, its own emails take over and an owner sees why', async (t) => {
  const log = t.mock.method(console, 'error', () => {});
  const no = () => Promise.reject(Object.assign(new Error('not for noor@example.com'), { code: 'auth/insufficient-permission' }));
  const without = { getUser: (uid: string) => auth.getUser(uid), getUserByEmail: (email: string) => auth.getUserByEmail(email), generatePasswordResetLink: no, generateEmailVerificationLink: no };
  const { sent, fetch } = service();
  for (const asked of [password, { kind: 'test', uid: 'noor', language: 'en', name: 'invite' }]) {
    await db.doc('plugins/email').delete();
    assert.equal(await ask(fetch, asked, { auth: without }), false);
    const health = await read('plugins/email');
    assert.equal(health?.problem, 'no-rights');
    assert.ok(health?.brokenUntil.toMillis() > Date.now());
  }
  assert.equal(sent.length, 0);
  assert.ok(!JSON.stringify(log.mock.calls.map((call) => call.arguments)).includes('noor'));
});

test('own emails: requests are deleted after a day', async () => {
  await db.doc('emails/old').set({ email: 'left@example.com', createdAt: Timestamp.fromMillis(Date.now() - 25 * 3_600_000) });
  await db.doc('emailTurns/old').set({ request: 'old', createdAt: Timestamp.fromMillis(Date.now() - 25 * 3_600_000) });
  await ask(service().fetch, password);
  assert.equal(await read('emails/old'), undefined);
  assert.equal(await read('emailTurns/old'), undefined);
});
