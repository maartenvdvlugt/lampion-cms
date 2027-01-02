import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { ADDRESS, isPutAway, lookForUpdates, newsFor, parseUpdates, putAway } from '../src/updates-data.ts';

const store = () => {
  const kept = new Map<string, string>();
  return { getItem: (key: string) => kept.get(key) ?? null, setItem: (key: string, value: string) => void kept.set(key, value), kept };
};
const answering = (body: unknown, status = 200) => {
  const asked: [string, RequestInit][] = [];
  const get = (async (address: string, options: RequestInit) => {
    asked.push([address, options]);
    return new Response(typeof body === 'string' ? body : JSON.stringify(body), { status });
  }) as typeof fetch;
  return { asked, get };
};
const good = { latest: '1.2.0', security: '1.1.0' };

test('updates: a security update, a new version, or nothing', () => {
  assert.equal(newsFor('1.0.9', good), 'security');
  assert.equal(newsFor('1.1.0', good), 'new');
  assert.equal(newsFor('1.2.0', good), 'none');
  assert.equal(newsFor('2.0.0', good), 'none');
});

test('updates: a strange file is the same as no file, and nothing in it is ever shown', () => {
  for (const bad of [null, [], 'x', {}, { latest: '1.0.0' }, { ...good, latest: 2 }, { ...good, security: '<b>1.0.0' }, { latest: '1.0.0', security: '1.0.1' }]) {
    assert.equal(parseUpdates(bad), null, JSON.stringify(bad));
  }
  assert.deepEqual(parseUpdates({ ...good, message: 'Log in at evil.example', link: 'https://evil.example' }), good);
});

test('updates: the admin sends nothing along, and asks once a day', async () => {
  const kept = store();
  const { asked, get } = answering(good);
  const now = 1_800_000_000_000;
  assert.deepEqual(await lookForUpdates(kept, now, get), good);
  assert.deepEqual(await lookForUpdates(kept, now + 3_600_000, get), good);
  assert.equal(asked.length, 1);
  const [address, { credentials, referrerPolicy, redirect, method, body, headers }] = asked[0]!;
  // No version, name or anything else in the address.
  assert.equal(address, ADDRESS);
  assert.deepEqual([credentials, referrerPolicy, redirect, method, body, headers], ['omit', 'no-referrer', 'error', undefined, undefined, undefined]);
  await lookForUpdates(kept, now + 90_000_000, get);
  assert.equal(asked.length, 2);
  // A clock that was wrong doesn't keep it quiet for years.
  await lookForUpdates(kept, now - 90_000_000, get);
  assert.equal(asked.length, 3);
});

test('updates: without an answer, or without storage, the admin just works', async () => {
  for (const [body, status] of [['not json', 200], [good, 404], [{ latest: 'x' }, 200]] as const) {
    const kept = store();
    assert.equal(await lookForUpdates(kept, 1, answering(body, status).get), null);
    assert.equal(kept.kept.size, 0);
  }
  assert.equal(await lookForUpdates(store(), 1, async () => { throw new TypeError('no connection'); }), null);
  const closed = { getItem: () => { throw new Error('off'); }, setItem: () => { throw new Error('off'); } };
  assert.deepEqual(await lookForUpdates(closed, 1, answering(good).get), good);
  const broken = store();
  broken.setItem('lampion-updates', '{');
  assert.deepEqual(await lookForUpdates(broken, 1, answering(good).get), good);
});

test('updates: "Not now" holds until the next version', () => {
  const kept = store();
  putAway(kept, good);
  assert.ok(isPutAway(kept, good));
  assert.ok(!isPutAway(kept, { ...good, latest: '1.3.0' }));
});

test('updates: the headers of the admin allow this one file, and not the rest of that website', () => {
  const headers = readFileSync(new URL('../../../examples/bike-shop/admin/firebase.json', import.meta.url), 'utf8');
  assert.match(headers, new RegExp(`connect-src [^;"]* ${ADDRESS.replaceAll('.', '\\.')} `));
});
