import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { test } from 'node:test';
import { newDraft, type Block } from '@lampion-cms/core';
import bikeShop from '../../../examples/bike-shop/lampion.config.ts';
import { changedParts, difference, explain, pagesOf, partsOf, problemsIn, valuesOf, withEdits, wordsOf } from '../src/content.ts';
import { TEXTS, chooseLanguage, clock, weekday, withRegion } from '../src/texts.ts';
import { readRoute } from '../src/route.ts';

const problemsOf = (page: string, fields: Record<string, unknown>) => {
  const draft = newDraft(bikeShop, page, { uid: 'a', now: 0 }, { fields });
  return problemsIn(bikeShop, page, draft).map((problem) => explain(TEXTS.en, partsOf(bikeShop, page), problem));
};

test('pages: only fixed pages, in the order of the config', () => {
  assert.deepEqual(pagesOf(bikeShop), ['home', 'repairs', 'contact', 'about', 'newsPage']);
});

test('changes: the order in which the database gives names back is not a change', () => {
  const parts = partsOf(bikeShop, 'repairs');
  const before = valuesOf(bikeShop, 'repairs', { description: '', fields: { prices: [{ id: 'a', name: 'Tyre', price: '€16' }] } });
  const again = valuesOf(bikeShop, 'repairs', { description: '', fields: { prices: [{ price: '€16', name: 'Tyre', id: 'a' }] } });
  assert.deepEqual(changedParts(parts, before, again), []);

  const after = valuesOf(bikeShop, 'repairs', { description: 'New', fields: { heading: 'Hi', prices: [] } });
  assert.deepEqual(changedParts(parts, before, after).map(({ path }) => path), ['fields.heading', 'fields.prices', 'description']);
});

test('edits: what this config does not know stays stored', () => {
  const stored = { description: 'Old', fields: { heading: 'Old', fromAnOlderConfig: 1 } };
  assert.deepEqual(withEdits(stored, { 'fields.heading': 'New' }), {
    description: 'Old',
    fields: { heading: 'New', fromAnOlderConfig: 1 },
  });
  assert.deepEqual(withEdits(null, { description: 'New' }), { description: 'New', fields: {} });
});

test('problems: explained in words that say where it is', () => {
  const late = [{ from: '18:00', to: '09:00' }];
  assert.deepEqual(problemsOf('contact', { heading: 'Hi', email: 'me@', phone: 'call me', hours: { monday: late } }), [
    'Monday closes before it opens.',
    'Phone number can only have numbers and + ( ) - . /',
    'Email address isn’t a complete email address.',
  ]);
  assert.deepEqual(problemsOf('contact', { heading: 'Hi', address: { street: 'Kade 1' } }), ['City is empty.']);
  assert.deepEqual(problemsOf('repairs', { heading: ' ', prices: [{ id: 'a', name: 'Tyre', price: '1' }, { id: 'b', name: 'Chain' }] }), [
    'Heading is empty.',
    'Price list, row 2: Price is empty.',
  ]);
});

test('difference: marks whole words and loses nothing', () => {
  const { before, after } = difference('We fix most bikes today', 'We fix all bikes today');
  assert.deepEqual(before, { start: 'We fix ', changed: 'most', end: ' bikes today' });
  assert.deepEqual(after, { start: 'We fix ', changed: 'all', end: ' bikes today' });
  for (const [a, b] of [['', 'new'], ['a a a', 'a a'], ['same', 'same'], ['a\n\nb', 'a b']] as const) {
    const parts = difference(a, b);
    assert.equal(Object.values(parts.before).join(''), a);
    assert.equal(Object.values(parts.after).join(''), b);
  }
});

test('addresses: an unknown page opens the list', () => {
  const read = (hash: string) => readRoute(hash, ['home']);
  assert.deepEqual(read(''), { screen: 'pages' });
  assert.deepEqual(read('#/pages/gone'), { screen: 'pages' });
  assert.deepEqual(read('#/pages/home'), { screen: 'edit', page: 'home' });
  assert.deepEqual(read('#/pages/home/at/fields.hours'), { screen: 'edit', page: 'home', at: 'fields.hours' });
  assert.deepEqual(read('#/pages/home/check'), { screen: 'check', page: 'home' });
});

test('texts: dates, times and plurals follow the language', () => {
  assert.equal(TEXTS.en.status.changes(1), '1 change not published');
  assert.equal(TEXTS.en.status.changes(1200), '1,200 changes not published');
  const german = { ...TEXTS.en, locale: 'de-DE' };
  const american = { ...TEXTS.en, locale: 'en-US' };
  assert.deepEqual([weekday(german, 'monday'), weekday(german, 'sunday', 'short')], ['Montag', 'So']);
  assert.match(clock(american, '17:30'), /^5:30\sPM$/);
  assert.equal(clock(TEXTS.en, '17:30'), '17:30');
});

test('texts: every language is complete, and nothing was left in English', () => {
  const flat = (value: unknown, at = ''): [string, string][] =>
    typeof value === 'string' ? [[at, value]]
    : typeof value === 'function' ? [[at, String(value('A', 2, 'B'))], [`${at} 1`, String(value(1, 1, 'B'))]]
    : Object.entries(value as object).flatMap(([key, part]) => flat(part, `${at}.${key}`));
  const english = Object.fromEntries(flat(TEXTS.en));
  // Words that are the same in both languages.
  const same = ['.direction', '.menu.title', '.pages.status', '.edit.inGoogle', '.field.open', '.block.link'];
  const dutch = flat(TEXTS.nl);
  assert.deepEqual(dutch.map(([at]) => at).sort(), Object.keys(english).sort());
  assert.deepEqual(dutch.filter(([at, text]) => text === english[at]).map(([at]) => at), same);
  assert.equal(TEXTS.nl.status.changes(1200), '1.200 wijzigingen niet gepubliceerd');
});

test('texts: what someone chose comes first, then the browser', () => {
  assert.equal(chooseLanguage(null, ['fr-FR', 'nl-BE', 'en']), 'nl');
  assert.equal(chooseLanguage('en', ['nl-NL']), 'en');
  for (const bad of ['toString', 7, 'de']) assert.equal(chooseLanguage(bad, ['de']), 'en');
  assert.equal(withRegion(TEXTS.nl, ['en-US', 'nl', 'nl-BE']).locale, 'nl-BE');
  assert.equal(withRegion(TEXTS.en, ['nl-NL', 'en']).locale, 'en-GB');
});

test('structure: screens hold no texts of their own', () => {
  const folder = new URL('../src/', import.meta.url);
  for (const file of readdirSync(folder).filter((name) => name.endsWith('.tsx'))) {
    const source = readFileSync(new URL(file, folder), 'utf8').replace(/\{?\/\*[\s\S]*?\*\/\}?|^\s*\/\/.*$/gm, '');
    const inTags = source.match(/>\s*[A-Za-z][\w’,.?! ]{2,}\s*<\//g) ?? [];
    const inStrings = source.match(/(?:aria-label|title|alt|about|says|placeholder)="[^"]+"/g) ?? [];
    const sentences = source.match(/'[A-Z][a-z’]+ [^']*'/g) ?? [];
    assert.deepEqual([...inTags, ...inStrings, ...sentences], [], `${file} has texts that belong in texts.ts.`);
  }
});

test('long texts: problems say which part, and comparing uses plain words', () => {
  const text = [
    { id: 'a', type: 'text', parts: [{ type: 'paragraph', text: [{ text: 'See ' }, { text: 'prices', link: '/repairs' }] }] },
    { id: 'b', type: 'button', label: '', link: null },
    { id: 'c', type: 'quote', text: 'Great', source: 'Anna' },
  ];
  assert.deepEqual(problemsOf('about', { heading: 'Hi', text }), [
    'Text, part 2: Words on the button is empty.',
    'Text, part 2: Link doesn’t work, or is empty.',
  ]);
  const blocks = valuesOf(bikeShop, 'about', { description: '', fields: { text } })['fields.text'] as Block[];
  assert.equal(wordsOf(blocks), 'See prices (/repairs)\n\n“Great” Anna');
});
