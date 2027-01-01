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
