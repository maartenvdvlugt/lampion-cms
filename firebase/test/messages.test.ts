/** Forms are the only place where strangers can write. What they can do, and how much. */
import assert from 'node:assert/strict';
import { test, type TestContext } from 'node:test';
import { collection, doc, getDocs, updateDoc, writeBatch, type Firestore } from 'firebase/firestore';
import bikeShop from '../../examples/bike-shop/lampion.config.ts';
import { formIn, MAX_PER_HOUR, messageId, readMessage, TRAP } from '../../packages/core/src/index.ts';
import { MAX_STORED } from '../../packages/core/src/forms.ts';
import { sendMessage } from '../../packages/website/src/index.ts';
import { deleteMessages, deleteOld, KEEP, MANY, markRead, saveFormSettings, watchFormSettings, watchMessages, watchNew } from '../../packages/admin/src/messages-data.ts';
import { as, inDays, no, now, put, read, remove, see, setUp, stranger, withoutRules, yes } from './helpers.ts';

setUp();

const idAt = (place: number, hours = 0) => messageId(new Date(Date.now() + hours * 3_600_000), place);
const message = (wrong: object = {}) => ({ form: 'contact', language: 'en', fields: '{"name":"Ann"}', createdAt: now(), read: false, ...wrong });
const send = (db: Firestore, wrong: object = {}, id = idAt(1)) => put(db, `messages/${id}`, message(wrong));
const count = async () => {
  let size = 0;
  await withoutRules(async (db) => {
    size = (await getDocs(collection(db, 'messages'))).size;
  });
  return size;
};

test('a stranger can send a message, and never read, change or delete one', async () => {
  const id = idAt(1);
  await yes(send(stranger(), {}, id));
  for (const db of [stranger(), as('nobody'), as('member'), as('writer'), as('newsEditor'), as('sly')]) {
    await no(see(db, `messages/${id}`));
    await no(getDocs(collection(db, 'messages')));
    await no(updateDoc(doc(db, 'messages', id), { read: true }));
    await no(remove(db, `messages/${id}`));
    // Writing over someone else's message.
    await no(send(db, { fields: '{}' }, id));
  }
  assert.equal((await read<{ fields: string }>(`messages/${id}`)).fields, '{"name":"Ann"}');
});

test('a message has a fixed shape and size', async () => {
  const db = stranger();
  for (const wrong of [
    { fields: 'x'.repeat(MAX_STORED + 1) }, { fields: { name: 'Ann' } }, { fields: ['x'] },
    { form: 'a b' }, { form: 'x'.repeat(41) }, { form: 1 }, { language: 'x'.repeat(36) }, { language: '' },
    { read: true }, { read: 'no' }, { createdAt: inDays(1) }, { createdAt: 'now' }, { extra: 'x' },
  ]) {
    await no(send(db, wrong));
  }
  const { read: _, ...incomplete } = message();
  await no(put(db, `messages/${idAt(1)}`, incomplete));
  await yes(send(db, { fields: 'x'.repeat(MAX_STORED) }));
});

test('a message only fits in this hour, and under a number below the maximum', async () => {
  const hour = idAt(0).split('-')[0]!;
  for (const id of [idAt(1, -1), idAt(1, 1), idAt(1, 24), idAt(MAX_PER_HOUR), `${hour}-7`, `${hour}-007`, `${hour}-07-a`, `${hour}`, `${hour}-a7`, 'hello']) {
    await no(send(stranger(), {}, id));
  }
  await no(put(stranger(), `messages/${idAt(1)}/more/x`, message()));
});

test('a flood stops at the maximum, also when it comes in one go', async () => {
  const db = stranger();
  const batch = writeBatch(db);
  for (let place = 0; place < MAX_PER_HOUR; place++) batch.set(doc(db, 'messages', idAt(place)), message());
  await yes(batch.commit());
  for (let place = 0; place < 100; place++) await no(send(db, {}, idAt(place)));
  assert.equal(await count(), MAX_PER_HOUR);
});
test('nobody can send while forms are off, or were never switched on', async () => {
  await yes(put(as('owner'), 'settings/forms', { open: false, keepDays: 90 }));
  await no(send(stranger()));
  await no(send(as('owner')));
  await withoutRules((db) => remove(db, 'settings/forms'));
  await no(send(stranger()));
});

test('owners and editors read messages, mark them as read and delete them', async () => {
  for (const uid of ['owner', 'editor']) {
    const id = idAt(2);
    await yes(send(stranger(), {}, id));
    const db = as(uid);
    await yes(getDocs(collection(db, 'messages')));
    await yes(updateDoc(doc(db, 'messages', id), { read: true }));
    await no(updateDoc(doc(db, 'messages', id), { read: 'yes' }));
    await no(updateDoc(doc(db, 'messages', id), { fields: '{"name":"Someone else"}' }));
    await yes(remove(db, `messages/${id}`));
  }
});

test('settings of forms: owners only, only known values, and visitors can see them', async () => {
  for (const db of [stranger(), as('editor'), as('member'), as('writer')]) await no(put(db, 'settings/forms', { open: true, keepDays: null }));
  const db = as('owner');
  for (const keepDays of [30, 90, 365, null]) await yes(put(db, 'settings/forms', { open: true, keepDays }));
  for (const wrong of [{ open: true, keepDays: 0 }, { open: 'yes', keepDays: 30 }, { open: true }, { open: true, keepDays: 30, extra: 1 }]) await no(put(db, 'settings/forms', wrong));
  await no(remove(db, 'settings/forms'));
  await yes(see(stranger(), 'settings/forms'));
});

// ---------- The way a website sends it ----------

const target = { projectId: 'demo-lampion', server: 'http://127.0.0.1:8080' };
const form = formIn(bikeShop, 'contact', 'nl');
const typed = (more: Record<string, string> = {}) => {
  const values: Record<string, string> = { name: 'Ann', email: 'ann@x.nl', message: 'Hallo', ...more };
  return (name: string) => values[name] ?? null;
};
/** Counts the requests, because each one that arrives can cost something. */
function countRequests(t: TestContext): () => number {
  let requests = 0;
  const real = globalThis.fetch;
  t.mock.method(globalThis, 'fetch', (...given: Parameters<typeof fetch>) => {
    requests++;
    return real(...given);
  });
  return () => requests;
}

test('a website sends a message that the admin can read', async (t) => {
  const requests = countRequests(t);
  assert.equal(await sendMessage(target, form, typed()), true);
  assert.equal(requests(), 1);
  let found: unknown;
  await withoutRules(async (db) => {
    found = (await getDocs(collection(db, 'messages'))).docs[0]?.data();
  });
  const message = readMessage(bikeShop, found);
  assert.deepEqual([message.from, message.email, message.language], ['Ann', 'ann@x.nl', 'nl']);
  assert.ok((found as { createdAt?: unknown }).createdAt);
});

test('a website doesn’t send what is wrong, or what a robot filled in', async (t) => {
  const requests = countRequests(t);
  assert.equal(await sendMessage(target, form, typed({ email: 'ann' })), false);
  assert.equal(await sendMessage(target, form, typed({ [TRAP]: 'https://spam.example' })), true);
  assert.equal(requests(), 0);
});

test('a message arrives when the clock of the visitor is wrong', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: new Date('2031-05-05T05:05:05Z') });
  assert.equal(await sendMessage(target, form, typed()), true);
  assert.equal(await count(), 1);
});

test('a message finds a free number when most are taken, and gives up when all are', async (t) => {
  const fill = (places: number[]) => withoutRules(async (db) => {
    for (const place of places) await put(db, `messages/${idAt(place)}`, message());
  });
  // Always the first number that wasn't tried yet.
  t.mock.method(Math, 'random', () => 0);
  await fill([0, 1, 2, 3, 4, 5]);
  assert.equal(await sendMessage(target, form, typed()), true);
  assert.equal(await count(), 7);
  await fill(Array.from({ length: MAX_PER_HOUR }, (_, place) => place));
  const requests = countRequests(t);
  assert.equal(await sendMessage(target, form, typed()), false);
  assert.ok(requests() < 10);
});

test('a website stops trying when forms are off, or when there is no connection', async (t) => {
  await withoutRules((db) => put(db, 'settings/forms', { open: false, keepDays: null }));
  const requests = countRequests(t);
  assert.equal(await sendMessage(target, form, typed()), false);
  assert.equal(requests(), 2);
  assert.equal(await sendMessage({ ...target, server: 'http://127.0.0.1:1' }, form, typed()), false);
});

/** Puts messages there that are some days old. Visitors can't do that. */
const old = (...days: number[]) =>
  withoutRules(async (db) => {
    const batch = writeBatch(db);
    days.forEach((age, i) => batch.set(doc(db, 'messages', `old-${i}`), message({ createdAt: inDays(-age), fields: JSON.stringify({ name: `${age} days` }) })));
    await batch.commit();
  });
/** What a screen hears first. */
const first = <T>(t: TestContext, watch: (use: (value: T) => void) => () => void) =>
  new Promise<T>((use) => t.after(watch(use)));

test('admin: counts new messages, shows the newest first, and marks one as read', async (t) => {
  await old(1, 3, 2);
  const db = as('editor');
  await yes(markRead(db, 'old-1'));
  assert.equal(await first(t, (use) => watchNew(as('owner'), use)), 2);
  const [messages, hasMore] = await first<[{ from: string; read: boolean }[], boolean]>(t, (use) =>
    watchMessages(as('owner'), bikeShop, 2, (...found) => use(found)),
  );
  assert.deepEqual(messages.map(({ from, read }) => [from, read]), [['1 days', false], ['2 days', false]]);
  assert.equal(hasMore, true);
  await old(...Array<number>(MANY + 20).fill(1));
  assert.equal(await first(t, (use) => watchNew(as('editor'), use)), MANY + 1);
});

test('admin: deletes what is older than the owner wants to keep, and nothing else', async () => {
  await old(400, 91, 89, 31, 29);
  const db = as('editor');
  assert.equal(await deleteOld(db, null, new Date()), 0);
  assert.equal(await deleteOld(db, 90, new Date(NaN)), 0);
  assert.equal(await count(), 5);
  assert.equal(await deleteOld(db, 90, new Date()), 2);
  assert.equal(await deleteOld(db, 30, new Date()), 2);
  assert.equal((await read<{ fields: string }>('messages/old-4')).fields, '{"name":"29 days"}');
  await no(deleteOld(as('writer'), 30, new Date()));
});

test('admin: deletes more messages than fit in one go', async () => {
  for (const part of [0, 1]) {
    await withoutRules(async (db) => {
      const batch = writeBatch(db);
      for (let i = 0; i < 300; i++) batch.set(doc(db, 'messages', `${part}-${i}`), message({ createdAt: inDays(-40) }));
      await batch.commit();
    });
  }
  const ids = Array.from({ length: 300 }, (_, i) => `0-${i}`);
  await yes(deleteMessages(as('editor'), ids.slice(0, 50)));
  assert.equal(await deleteOld(as('editor'), 30, new Date()), 550);
  assert.equal(await count(), 0);
});

test('admin: only an owner changes the settings of forms', async (t) => {
  for (const keepDays of KEEP) await yes(saveFormSettings(as('owner'), { open: false, keepDays }));
  await no(saveFormSettings(as('editor'), { open: true, keepDays: 30 }));
  assert.deepEqual(await first(t, (use) => watchFormSettings(as('editor'), use)), { open: false, keepDays: null });
  await withoutRules((db) => remove(db, 'settings/forms'));
  assert.deepEqual(await first(t, (use) => watchFormSettings(as('owner'), use)), { open: false, keepDays: 90 });
});
