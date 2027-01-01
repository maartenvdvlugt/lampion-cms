import assert from 'node:assert/strict';
import { test } from 'node:test';
import { defineConfig } from '@lampion-cms/core';
import { pathsToVisit } from '../src/tell-website.ts';

const config = defineConfig({
  site: { name: 'Shop', url: 'https://shop.example', language: 'en', otherLanguages: { nl: {} } },
  types: {
    home: { label: 'Home', amount: 'one', path: '/', fields: {} },
    contact: { label: 'Contact', amount: 'one', path: '/contact', fields: {} },
    footer: { label: 'Footer', amount: 'one', fields: {} },
    news: { label: 'News', itemName: 'post', amount: 'many', path: '/news/:slug', fields: {} },
  },
});

test('after a change, the admin visits the item in every language, its old addresses and the fixed pages', () => {
  const lists = ['/lampion/search/en', '/lampion/search/nl', '/sitemap.xml'];
  assert.deepEqual(pathsToVisit(config, 'news', ['spring', 'nl/lente', 'old']).sort(), [
    '/', '/contact', ...lists.slice(0, 2), '/news/old', '/news/spring', '/nl', '/nl/contact', '/nl/news/lente', '/nl/news/old', '/nl/news/spring', '/sitemap.xml',
  ]);
  assert.deepEqual(pathsToVisit(config, 'contact', ['contact']).sort(), ['/', '/contact', ...lists.slice(0, 2), '/nl', '/nl/contact', '/sitemap.xml']);
});
