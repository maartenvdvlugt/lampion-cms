import assert from 'node:assert/strict';
import { test } from 'node:test';
import { changedDraft, defineConfig, field, newDraft, publication, type Changes, type Draft } from '@lampion-cms/core';
import { changesOf, partsOf, pathOf, valuesOf, withAllEdits } from '../src/content.ts';
import { readRoute, to } from '../src/route.ts';
import { TEXTS, languageName } from '../src/texts.ts';
import { canPublish, labelOfPiece, splitPath } from '../src/translating.ts';

const config = defineConfig({
  site: { name: 'Kade', url: 'https://kade.example', language: 'en-GB', currency: 'GBP', otherLanguages: { de: { currency: 'EUR' }, 'en-US': { currency: 'USD' } } },
  types: {
    repairs: {
      label: 'Repairs',
      amount: 'one',
      path: '/repairs',
      paths: { de: '/reparaturen' },
      fields: {
        heading: field.text({ label: 'Heading' }),
        prices: field.list({ label: 'Price list', itemLabel: 'price', fields: { name: field.text({ label: 'Repair' }), cost: field.price({ label: 'Cost', localized: true }) } }),
        photo: field.image({ label: 'Photo' }),
      },
    },
    news: { label: 'News', amount: 'many', path: '/news/:slug', fields: {} },
  },
});
const by = { uid: 'a', now: 0 };
const place = { id: 'repairs', type: 'repairs' };
const fields = { heading: 'Repairs', prices: [{ id: 'tyre', name: 'Tyre', cost: { amount: 14, currency: 'GBP' } }] };
const first = newDraft(config, 'repairs', by, { fields });
const live = publication(first, null, { item: 'repairs', version: 'v1' }, by).published;
const edit = (draft: Draft, edits: Record<string, unknown>): Draft => ({ ...draft, ...(withAllEdits(config, 'repairs', draft, edits) as Changes) });
const stateIn = (draft: Draft, language: string) => changesOf(config, place, draft, live).languages.find((one) => one.language === language)!;

test('translations: an edit goes to its own language, and the original stays', () => {
  const draft = edit(first, { 'in/de/title': 'Reparaturen', 'in/de/fields.prices.tyre.name': 'Reifen', 'fields.heading': 'All repairs' });
  assert.deepEqual(draft.translations.de?.values, { title: 'Reparaturen', 'fields.prices.tyre.name': 'Reifen' });
  assert.equal(draft.fields.heading, 'All repairs');
  assert.deepEqual(draft.fields.prices, fields.prices);
  const values = valuesOf(config, 'repairs', draft);
  assert.equal(values['in/de/title'], 'Reparaturen');
  assert.equal(values['in/de/fields.heading'], undefined);
  assert.equal(edit(draft, { 'in/de/title': undefined }).translations.de?.values.title, undefined);
});

test('translations: what is left to do, and what can be published', () => {
  const none = stateIn(first, 'de');
  assert.deepEqual([none.isIn, none.changes.length, canPublish(none)], [false, 0, false]);
  // Without a title visitors can't see it, so it can't be published yet.
  const started = edit(first, { 'in/de/fields.heading': 'Reparaturen' });
  assert.deepEqual([canPublish(stateIn(started, 'de')), changesOf(config, place, started, live).toPublish], [false, 0]);

  const draft = edit(started, { 'in/de/title': 'Reparaturen' });
  const state = stateIn(draft, 'de');
  assert.deepEqual(state.changes.map(({ piece }) => piece), ['title', 'fields.heading']);
  assert.deepEqual([canPublish(state), changesOf(config, place, draft, live).toPublish], [true, 2]);
  // The name and the price of the repair. The price, because Germany pays in euros.
  assert.deepEqual(state.pieces.filter((piece) => piece.state === 'missing').map(({ path }) => path), ['fields.prices.tyre.name', 'fields.prices.tyre.cost']);

  const later = edit(draft, { 'fields.heading': 'Prices' });
  assert.equal(stateIn(later, 'de').pieces.find(({ path }) => path === 'fields.heading')?.state, 'outdated');
  const checked = edit(later, { 'in/de/fields.heading': 'Reparaturen' });
  assert.equal(stateIn(checked, 'de').pieces.find(({ path }) => path === 'fields.heading')?.state, 'done');
});

test('translations: a country with the same language only needs its own price', () => {
  assert.equal(stateIn(first, 'en-US').isIn, true);
  assert.equal(stateIn(first, 'en-US').toDo, 1);
  const draft = edit(first, { 'in/en-US/fields.prices.tyre.cost': { amount: 18, currency: 'USD' } });
  assert.equal(stateIn(draft, 'en-US').toDo, 0);
});

test('translations: a page can be left out of a language', () => {
  const state = stateIn(edit(first, { 'in/en-US/hidden': true }), 'en-US');
  assert.deepEqual([state.isIn, state.isLive, state.toDo, canPublish(state)], [false, true, 0, true]);

  // What was written before stays for when the page comes back. It isn't a change for the website.
  const draft = edit(first, { 'in/de/title': 'Reparaturen' });
  const gone = changedDraft(config, draft, edit(draft, { 'in/de/hidden': true }), by);
  const isGone = publication(gone, live, { item: 'repairs', version: 'v2' }, by).published;
  assert.equal(JSON.stringify(isGone).includes('Reparaturen'), false);
  const after = changesOf(config, place, gone, isGone);
  assert.deepEqual([after.toPublish, after.languages[0]!.changes, valuesOf(config, 'repairs', gone)['in/de/title']], [0, [], 'Reparaturen']);
  const again = changedDraft(config, gone, edit(gone, { 'in/de/hidden': false }), by);
  assert.deepEqual([again.translations.de?.values.title, again.resting], ['Reparaturen', {}]);
});

test('translations: names, addresses and screens', () => {
  const values = valuesOf(config, 'repairs', first);
  const label = (path: string, only: 'alt' | null = null) => labelOfPiece(TEXTS.en, partsOf(config, 'repairs'), values, { path, only });
  assert.equal(label('fields.prices.tyre.name'), 'Price list, row 1: Repair');
  assert.equal(label('fields.photo.alt', 'alt'), 'Photo: What is in the photo?');
  assert.equal(languageName(TEXTS.nl, 'nl-BE'), 'Nederlands (België)');
  assert.deepEqual(splitPath('in/de/fields.text'), { language: 'de', path: 'fields.text' });
  assert.equal(splitPath('fields.text'), null);

  assert.equal(pathOf(config, 'repairs', null, 'de'), '/de/reparaturen');
  assert.equal(pathOf(config, 'news', 'spring', 'de'), '/de/news/spring');
  assert.equal(pathOf(config, 'news', '', 'de'), null);
  const open = (address: string) => readRoute(address, ['repairs'], ['news']);
  assert.deepEqual(open(to.translate(place, 'de')), { screen: 'translate', place, language: 'de' });
  assert.deepEqual(open(to.preview(place, 'de')), { screen: 'preview', place, language: 'de' });
});
