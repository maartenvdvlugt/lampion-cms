import assert from 'node:assert/strict';
import { beforeEach, test } from 'node:test';
import type { Plugins } from '@lampion-cms/core';
import { send } from '../../packages/plugins/src/email.ts';
import { takeTurn } from '../../packages/plugins/src/limits.ts';
import { emailMessage, emailTest, MESSAGE_LIMIT, TEST_LIMIT, type EmailWork } from '../../packages/plugins/src/messages.ts';
import { db, empty, read, service, workWith } from './helpers.ts';

const key = 'secret-key-123';
const account = '3f2b8c1e-0000-4000-8000-000000000000';
const people: Record<string, { email?: string; disabled: boolean }> = {
  noor: { email: 'noor@example.com', disabled: false },
  daan: { email: 'daan@example.com', disabled: false },
  gone: { email: 'gone@example.com', disabled: false },
  off: { email: 'off@example.com', disabled: true },
  writer: { email: 'writer@example.com', disabled: false },
};
const work = (fetch: typeof globalThis.fetch, more: Partial<EmailWork> = {}): EmailWork => ({
  ...workWith({ key, fetch }),
  auth: {
    getUser: async (uid) => {
      if (!people[uid]) throw new Error('not found');
      return people[uid] as Awaited<ReturnType<EmailWork['auth']['getUser']>>;
    },
  },
  admin: 'https://admin.example.com/',
  ...more,
});
const message = (fields: object, form = 'contact') => ({ form, language: 'en', fields: JSON.stringify(fields) });

beforeEach(async () => {
  await empty();
  await db.doc('team/noor').set({ role: 'owner', email: 'noor@example.com', language: 'nl' });
  await db.doc('team/daan').set({ role: 'editor', email: 'daan@example.com' });
  await db.doc('team/off').set({ role: 'editor', email: 'off@example.com' });
  await db.doc('team/writer').set({ role: 'writer', email: 'writer@example.com' });
  await db.doc('roles/writer').set({ rights: ['content.edit'] });
});

test('email: every service gets the key in a header, and follows nobody', async () => {
  const { config } = workWith({});
  const mail = { to: 'a@example.com', subject: 'Hi\r\nBcc: b@example.com', text: 'Hello', replyTo: 'c@example.com', key: 'one' };
  const askOf = async (email: Plugins['email']) => {
    const { sent, fetch } = service();
    const site = { ...config.site, name: 'Kade "Cycles" <x@evil.example>\nBcc: y' };
    await send({ ...workWith({ key, fetch }), config: { ...config, site, plugins: { ...config.plugins!, email: email! } } }, mail);
    assert.equal(sent.length, 1);
    const { address, headers, body } = sent[0]!;
    assert.equal(headers['Idempotency-Key'], 'one');
    assert.doesNotMatch(JSON.stringify(body), new RegExp(key));
    assert.equal(body.subject, 'Hi Bcc: b@example.com');
    return { address, headers, body };
  };
  const from = 'website@example.com';
  const sender = '"Kade Cycles x evil.example Bcc y" <website@example.com>';
  const aha = await askOf({ service: 'ahasend', from, account });
  assert.equal(aha.address, `https://api.ahasend.com/v2/accounts/${account}/messages`);
  assert.equal(aha.headers.Authorization, `Bearer ${key}`);
  assert.deepEqual(aha.body.tracking, { open: false, click: false });
  assert.deepEqual(aha.body.recipients, [{ email: 'a@example.com' }]);
  const mint = await askOf({ service: 'lettermint', from });
  assert.equal(mint.address, 'https://api.lettermint.co/v1/send');
  assert.equal(mint.headers['x-lettermint-token'], key);
  assert.equal(mint.body.from, sender);
  assert.deepEqual(mint.body.settings, { track_opens: false, track_clicks: false });
  const resend = await askOf({ service: 'resend', from });
  assert.equal(resend.address, 'https://api.resend.com/emails');
  assert.equal(resend.headers.Authorization, `Bearer ${key}`);
  assert.equal(resend.body.from, sender);
});

test('email: a message goes to who was chosen and is still on the team', async () => {
  const { sent, fetch } = service();
  const fields = { name: 'Ilse', email: 'ilse@example.com', message: 'Hi <b>there</b>' };
  assert.equal(await emailMessage(work(fetch), 'none', message(fields)), 0);
  await db.doc('settings/emails').set({ messagesTo: ['noor', 'daan', 'gone', 'off', 'writer', 'a/b', 7] });
  assert.equal(await emailMessage(work(fetch), 'one', message(fields)), 2);
  // Firebase can report it twice.
  assert.equal(await emailMessage(work(fetch), 'one', message(fields)), 0);
  assert.deepEqual(sent.map(({ body }) => body.to), [['noor@example.com'], ['daan@example.com']]);
  const [dutch, english] = sent.map(({ body }) => body);
  assert.equal(dutch!.subject, 'Nieuw bericht: Contact form');
  assert.equal(english!.subject, 'New message: Contact form');
  assert.deepEqual(english!.reply_to, ['ilse@example.com']);
  assert.match(String(english!.text), /Hi <b>there<\/b>/);
  assert.match(String(english!.text), /https:\/\/admin\.example\.com\/#\/messages/);
  assert.equal(english!.html, undefined);
  assert.equal((await read('plugins/email'))?.problem, null);
});

test('email: nothing that a stranger typed gets in the subject, the sender or the address to answer', async () => {
  const { sent, fetch } = service();
  await db.doc('settings/emails').set({ messagesTo: ['daan'] });
  const evil = 'x@evil.example\r\nBcc: all@example.com';
  await emailMessage(work(fetch), 'one', message({ name: evil, email: 'a,b@evil.example', subject: evil }, evil));
  await emailMessage(work(fetch), 'two', { form: {}, fields: 7 });
  await emailMessage(work(fetch), 'three', undefined);
  assert.equal(sent.length, 3);
  for (const { body } of sent) {
    assert.equal(body.subject, 'New message: Kade Cycles');
    assert.equal(body.reply_to, undefined);
    assert.doesNotMatch(String(body.from), /evil/);
  }
});

test('email: a flood of messages stops, and the last email says so', async () => {
  const { sent, fetch } = service();
  await db.doc('settings/emails').set({ messagesTo: ['daan'] });
  for (let i = 0; i < MESSAGE_LIMIT.hour + 3; i++) await emailMessage(work(fetch), `event-${i}`, message({ name: 'x' }));
  assert.equal(sent.length, MESSAGE_LIMIT.hour);
  assert.deepEqual(sent.map(({ body }) => /last email for now/.test(String(body.text))).indexOf(true), MESSAGE_LIMIT.hour - 1);

  const day = { hour: 2, day: 3 };
  const at = (hours: number) => hours * 3_600_000 + 24 * 3_600_000;
  const turns = [];
  for (const [event, hours] of [['a', 0], ['b', 0], ['c', 0], ['d', 1], ['e', 2], ['f', 24]] as const) turns.push(await takeTurn(db, 'x', event, day, { now: at(hours) }) !== null);
  assert.deepEqual(turns, [true, true, false, true, false, true]);
});

test('email: a test only goes to the owner who asks, and not too often', async () => {
  const { sent, fetch } = service();
  for (const by of ['daan', 'gone', 'off', undefined, '../team/noor']) assert.equal(await emailTest(work(fetch), `no-${by}`, { by }), false);
  assert.equal(await emailTest(work(fetch), 'none', undefined), false);
  assert.equal(sent.length, 0);
  const answers = [];
  for (let i = 0; i <= TEST_LIMIT.hour; i++) answers.push(await emailTest(work(fetch), `event-${i}`, { by: 'noor', to: 'x@evil.example' }));
  assert.deepEqual(answers, [...Array(TEST_LIMIT.hour).fill(true), false]);
  assert.ok(sent.every(({ body }) => String(body.to) === 'noor@example.com'));
});

test('email: says what is wrong, without the key or an address', async (t) => {
  const log = t.mock.method(console, 'error', () => {});
  const problemOf = async (event: string, wrong: Partial<EmailWork>, fetch = service().fetch) => {
    assert.equal(await emailTest(work(fetch, wrong), event, { by: 'noor' }), false);
    return (await read('plugins/email'))?.problem;
  };
  assert.equal(await problemOf('a', { key: '' }), 'no-key');
  assert.equal(await problemOf('b', { key: `${key}\nX-Other: 1` }), 'no-key');
  assert.equal(await problemOf('c', {}, service(401).fetch), 'refused');
  const config = { ...work(fetch).config };
  const aha = { ...config, plugins: { ...config.plugins!, email: { service: 'ahasend', from: 'a@example.com', account } as const } };
  const takesNone: typeof globalThis.fetch = async () => Response.json({ data: [{ status: 'error', error: 'suppressed' }] }, { status: 202 });
  assert.equal(await problemOf('d', { config: aha }, takesNone), 'refused');
  for (const { arguments: said } of log.mock.calls) assert.doesNotMatch(said.join(' '), /secret-key|noor@/);
});
