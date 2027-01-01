import assert from 'node:assert/strict';
import { test } from 'node:test';
import { defineConfig, field, parseItem } from '../../core/src/index.ts';
import { search, searchText, type SearchPage } from '../src/index.ts';

const page = (title: string, text = '', description = ''): SearchPage => ({ path: `/${title}`, title, text, description });
const titles = (pages: SearchPage[], query: string) => search(pages, query).map(({ title }) => title);
const marked = (pages: SearchPage[], query: string) =>
  search(pages, query).map(({ excerpt }) => excerpt.map(({ text, found }) => (found ? `[${text}]` : text)).join(''));

test('the best pages come first, and every word has to be there', () => {
  const pages = [page('Contact', 'We fix a tyre'), page('Tyres and tubes'), page('Flat tyre'), page('Opening hours', 'Closed on Sunday')];
  assert.deepEqual(titles(pages, 'tyre'), ['Flat tyre', 'Tyres and tubes', 'Contact']);
  assert.deepEqual(titles(pages, 'fix  TYRE!'), ['Contact']);
  assert.deepEqual(titles(pages, 'tyre sunday'), []);
  for (const nothing of ['', '  ', '?!', '·']) assert.deepEqual(titles(pages, nothing), [], nothing);
  assert.equal(search(pages, 'e', 2).length, 2);
});

test('accents, capitals and long words do not matter', () => {
  const pages = [page('Crème brûlée'), page('Straße'), page('Fietsenwinkel'), page('نحن مفتوحون'), page('自転車の修理')];
  assert.deepEqual(titles(pages, 'creme BRULEE'), ['Crème brûlée']);
  assert.deepEqual(titles(pages, 'CRÈME'), ['Crème brûlée']);
  assert.deepEqual(titles(pages, 'strasse'), ['Straße']);
  assert.deepEqual(titles(pages, 'winkel'), ['Fietsenwinkel']);
  assert.deepEqual(titles(pages, 'مفتوحون'), ['نحن مفتوحون']);
  assert.deepEqual(titles(pages, '修理'), ['自転車の修理']);
});

test('the excerpt shows the words where they are, also after letters that change length', () => {
  assert.deepEqual(marked([page('a', 'Große Straße, schöne Räder')], 'rader'), ['Große Straße, schöne [Räder]']);
  assert.deepEqual(marked([page('a', '👋🏽 Hello e\u0301clair')], 'eclair'), ['👋🏽 Hello [e\u0301clair]']);
  const long = `${'before '.repeat(50)}bell ${'after '.repeat(50)}`;
  const [shown] = marked([page('a', long)], 'bell');
  assert.match(shown!, /^… (before )+\[bell\]( after)+ …$/);
  assert.ok(shown!.length < 190);
  // Only in the title: then the start of the description.
  assert.deepEqual(marked([page('Tyres', '', 'All sizes.')], 'tyres'), ['All sizes.']);
  assert.deepEqual(marked([page('Tyres', 'For every bike')], 'tyres'), ['For every bike']);
  // Text from an editor stays text.
  assert.deepEqual(marked([page('a', '<b>bell</b>')], 'bell'), ['<b>[bell]</b>']);
});

test('a strange or very long question is quick', () => {
  const pages = Array.from({ length: 300 }, (_, n) => page(`Page ${n}`, 'aaaaaaaaab '.repeat(500)));
  const start = performance.now();
  search(pages, 'a'.repeat(10_000));
  search(pages, '(a+)+$ [');
  assert.ok(performance.now() - start < 3000);
});

test('every text that visitors see is in the search file, and nothing else', () => {
  const config = defineConfig({
    site: { name: 'Shop', url: 'https://shop.example', language: 'en', currency: 'EUR' },
    types: {
      repairs: {
        label: 'Repairs', amount: 'one', path: '/repairs',
        fields: {
          heading: field.text({ label: 'Heading' }),
          story: field.richText({ label: 'Story' }),
          prices: field.list({ label: 'Prices', itemLabel: 'price', fields: { name: field.text({ label: 'Name' }), price: field.price({ label: 'Price' }) } }),
          address: field.address({ label: 'Address' }),
          photo: field.image({ label: 'Photo' }),
        },
      },
      note: { label: 'Note', amount: 'one', fields: { heading: field.text({ label: 'Heading' }) } },
    },
  });
  const read = (type: string, fields: object) =>
    parseItem(config, type, { type, section: 'pages', audience: 'public', slug: null, title: 'Repairs', description: 'What it costs', translations: {}, fields }).item!;
  const item = read('repairs', {
    heading: 'All\nrepairs',
    story: [
      { id: 'a', type: 'text', parts: [{ type: 'paragraph', text: [{ text: 'Made ' }, { text: 'well', bold: true }] }, { type: 'list', style: 'bullet', items: [{ text: [{ text: 'Fast' }] }] }] },
      { id: 'b', type: 'quote', text: 'Great!', source: 'Anna' },
    ],
    prices: [{ id: 'x', name: 'New chain', price: null }],
    address: { street: 'Molenkade 12', postalCode: '', city: 'Oudewaard', region: '', country: '' },
  });
  assert.deepEqual(searchText(config, item), {
    path: '/repairs', title: 'Repairs', description: 'What it costs',
    text: 'All repairs · Made well · Fast · Great! · Anna · New chain · Molenkade 12 · Oudewaard',
  });
  assert.equal(searchText(config, read('note', { heading: 'x' })), null);
});
