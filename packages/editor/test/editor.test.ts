import assert from 'node:assert/strict';
import { test } from 'node:test';
import { parseBlocks, type TextPart } from '@lampion-cms/core';
import { linkFrom } from '../src/link.ts';
import { fromDoc, toDoc } from '../src/prosemirror.ts';

const parts: TextPart[] = [
  { type: 'heading', level: 2, text: [{ text: 'Our workshop' }] },
  {
    type: 'paragraph',
    text: [
      { text: 'We are ' },
      { text: 'open', bold: true },
      { text: ' and ', bold: true, italic: true },
      { text: 'near', bold: true, italic: true, link: 'https://example.com/map' },
    ],
  },
  { type: 'list', style: 'number', items: [{ text: [{ text: 'One' }] }, { text: [{ text: 'Two', link: '/two' }] }] },
  { type: 'heading', level: 3, text: [{ text: 'Small' }] },
];

test('format: a text that goes through the editor comes out the same', () => {
  const out = fromDoc(toDoc(parts));
  assert.equal(JSON.stringify(out), JSON.stringify(parts));
  // Also after reading it from the database, or the admin would see a change that nobody made.
  const blocks = parseBlocks([{ id: 'a', type: 'text', parts: out }]);
  assert.equal(JSON.stringify(blocks.value), JSON.stringify([{ id: 'a', type: 'text', parts }]));
});

test('format: empty lines are left out, and an empty text is no text', () => {
  assert.deepEqual(fromDoc(toDoc([])), []);
  const empty: TextPart = { type: 'paragraph', text: [{ text: ' ' }] };
  const list: TextPart = { type: 'list', style: 'bullet', items: [{ text: [] }, { text: [{ text: 'One' }] }] };
  assert.deepEqual(fromDoc(toDoc([empty, list, { type: 'list', style: 'bullet', items: [] }])), [
    { type: 'list', style: 'bullet', items: [{ text: [{ text: 'One' }] }] },
  ]);
});

test('link: what people type becomes a link that works, or nothing', () => {
  const links = {
    ' example.com ': 'https://example.com',
    'www.example.com/a?b=c#d': 'https://www.example.com/a?b=c#d',
    'http://example.com': 'http://example.com',
    'noor@example.com': 'mailto:noor@example.com',
    '/contact': '/contact',
    'tel:5550142': 'tel:5550142',
    contact: null,
    'javascript:alert(1)': null,
    'javascript:alert(1).com': null,
    'two words.com': null,
    '': null,
  };
  for (const [typed, link] of Object.entries(links)) assert.equal(linkFrom(typed), link, typed);
});

test('structure: only one file touches ProseMirror', async () => {
  const { readdirSync, readFileSync } = await import('node:fs');
  const folder = new URL('../src/', import.meta.url);
  const files = readdirSync(folder).filter((file) => readFileSync(new URL(file, folder), 'utf8').includes("from 'prosemirror-"));
  assert.deepEqual(files, ['prosemirror.ts']);
});
