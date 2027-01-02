import assert from 'node:assert/strict';
import { test } from 'node:test';
import bikeShop from '../../../examples/bike-shop/lampion.config.ts';
import { defineConfig, field, newDraft, pageShowing, parseItem, togetherIn, withDrafts, type Changes, type Order } from '../src/index.ts';

const by = { uid: 'noor', now: 1 };

test('preview: takes along only what has no page of its own, and nothing for members', () => {
  const copy = (type: string, id: string, changes: Changes = {}) => ({ id, data: newDraft(bikeShop, type, by, { title: id, ...changes }) });
  const review = copy('reviews', 'anna');
  const given = { together: [review, copy('news', 'post'), copy('reviews', 'secret', { audience: 'members' }), { id: 1, data: {} }, { id: 'x' }, null, { id: 'x', data: { type: '__proto__', audience: 'public' } }] };
  assert.deepEqual(togetherIn(bikeShop, given).map(({ id }) => id), ['anna']);
  for (const wrong of [undefined, null, 1, {}, { together: 'x' }, { together: {} }]) assert.deepEqual(togetherIn(bikeShop, wrong), []);
  assert.equal(togetherIn(bikeShop, { together: Array(5000).fill(review) }).length, 100);
});

test('preview: a list as it will be after publishing, in the right order', () => {
  const shop = (order?: Order) => defineConfig({
    site: { name: 'x', url: 'https://x.example', language: 'en', otherLanguages: { nl: {} } },
    types: {
      home: { label: 'Home', amount: 'one', path: '/', fields: {} },
      projects: { label: 'Projects', amount: 'many', ...(order && { order }), fields: { year: field.number({ label: 'Year' }) } },
    },
  });
  const names = (order?: Order) => {
    const config = shop(order);
    const copy = (id: string, title: string, year: number) => ({ id, data: newDraft(config, 'projects', by, { title, fields: { year } }) });
    const live = [copy('b', 'Boat', 2020), copy('c', 'Car', 2010), copy('d', 'Dome', 2000)].map(({ id, data }) => parseItem(config, id, data).item!);
    return withDrafts(config, 'projects', live, [copy('a', 'Attic', 2015), copy('c', 'Zeppelin', 2030)], 'en').map(({ title }) => title);
  };
  assert.deepEqual(names(), ['Attic', 'Boat', 'Dome', 'Zeppelin']);
  assert.deepEqual(names('by hand'), ['Boat', 'Zeppelin', 'Dome', 'Attic']);
  assert.deepEqual(names({ field: 'year', first: 'highest' }), ['Zeppelin', 'Boat', 'Attic', 'Dome']);
  assert.deepEqual(names({ field: 'year', first: 'lowest' }), ['Dome', 'Attic', 'Boat', 'Zeppelin']);
  // What is left out of a language goes away there, and something that isn't content changes nothing.
  const config = shop();
  const draft = { ...newDraft(config, 'projects', by, { title: 'Boat' }), translations: { nl: { hidden: true } } };
  const live = [parseItem(config, 'b', newDraft(config, 'projects', by, { title: 'Boat' })).item!];
  assert.deepEqual(withDrafts(config, 'projects', live, [{ id: 'b', data: draft as never }], 'nl'), []);
  assert.deepEqual(withDrafts(config, 'projects', live, [{ id: 'z', data: { type: 'projects', audience: 'public' } }], 'nl'), live);
});

test('preview: the page that shows what has no page of its own', () => {
  assert.equal(pageShowing(bikeShop, 'reviews'), 'home');
  assert.equal(pageShowing(bikeShop, 'news'), undefined);
  assert.equal(pageShowing(bikeShop, 'nope'), undefined);
  const make = (reviews: object) => defineConfig({ ...bikeShop, types: { ...bikeShop.types, reviews: { ...bikeShop.types.reviews, ...reviews } } });
  assert.equal(pageShowing(make({ shownOn: 'about' }), 'reviews'), 'about');
  assert.equal(pageShowing(make({ shownOn: undefined }), 'reviews'), 'home');
  assert.throws(() => make({ shownOn: 'news' }), /shownOn is "news", but must be the name of a fixed page/);
  assert.throws(() => make({ shownOn: '__proto__' }), /must be the name of a fixed page/);
  assert.throws(() => make({ path: '/reviews/:slug' }), /only for content without a path/);
});
