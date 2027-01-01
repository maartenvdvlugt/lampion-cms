import assert from 'node:assert/strict';
import { test } from 'node:test';
import { defineConfig, type Plugins } from '../src/index.ts';

const withPlugins = (plugins: unknown) =>
  defineConfig({ site: { name: 'x', url: 'https://example.com', language: 'en' }, types: {}, plugins: plugins as Plugins });

test('plug-ins: only the ones of Lampion, with the services it knows', () => {
  assert.ok(withPlugins({ region: 'europe-west1', rebuild: { host: 'netlify' } }));
  assert.throws(() => withPlugins({ region: 'eur3' }), /plugins\.region is "eur3"/);
  assert.throws(() => withPlugins({ region: 'europe-west1', rebuild: { host: 'evil.example' } }), /plugins\.rebuild\.host is "evil\.example".*netlify, vercel, cloudflare/);
  assert.throws(() => withPlugins({ region: 'europe-west1', rebuild: { host: 'constructor' } }), /plugins\.rebuild\.host/);
});

test('plug-ins: emails come from one plain address, at a service that it knows', () => {
  const withEmail = (email: unknown) => withPlugins({ region: 'europe-west1', email });
  assert.ok(withEmail({ service: 'resend', from: 'website@example.com' }));
  assert.ok(withEmail({ service: 'ahasend', from: 'website@example.com', account: '3f2b8c1e-0000-4000-8000-000000000000' }));
  for (const account of [undefined, '', '../../x', 'https://evil.example']) {
    assert.throws(() => withEmail({ service: 'ahasend', from: 'website@example.com', account }), /plugins\.email\.account/);
  }
  assert.throws(() => withEmail({ service: 'toString', from: 'website@example.com' }), /plugins\.email\.service/);
  for (const from of ['Shop <a@example.com>', 'a@example.com\nBcc: b@example.com', 'a@example.com, b@example.com', 'example.com', 'a@localhost']) {
    assert.throws(() => withEmail({ service: 'resend', from }), /plugins\.email\.from/, from);
  }
});
