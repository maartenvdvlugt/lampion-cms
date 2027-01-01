import assert from 'node:assert/strict';
import { test } from 'node:test';
import { defineConfig, field, type TextPart } from '@lampion-cms/core';
import { readRoute, to } from '../src/route.ts';
import { keyOf, solvedIn, tipsIn } from '../src/tips.ts';

const config = defineConfig({
  site: { name: 'Kade', url: 'https://kade.example', language: 'en', otherLanguages: { nl: {}, 'nl-BE': {} } },
  types: {
    home: {
      label: 'Home',
      amount: 'one',
      path: '/',
      fields: {
        heading: field.text({ label: 'Heading' }),
        intro: field.longText({ label: 'Introduction' }),
        photo: field.image({ label: 'Photo' }),
        more: field.link({ label: 'Link' }),
        text: field.richText({ label: 'Text' }),
        team: field.list({ label: 'Team', itemLabel: 'person', fields: { name: field.text({ label: 'Name' }), photo: field.image({ label: 'Photo' }) } }),
      },
    },
  },
});
const look = (fields: Record<string, unknown>, rest = {}) => tipsIn(config, 'home', { title: 'Home', fields, ...rest });
const codes = (fields: Record<string, unknown>) => look(fields).map(({ code }) => code);
const photo = (alt: string, decorative = false) => ({ source: 'address', address: '/photos/a.jpg', alt, decorative });
const text = (...parts: TextPart[]) => ({ text: [{ id: 'one', type: 'text', parts }] });
const p = (words: string, more = {}): TextPart => ({ type: 'paragraph', text: [{ text: words, ...more }] });
const h = (level: 2 | 3, words: string): TextPart => ({ type: 'heading', level, text: [{ text: words }] });

test('tips: a photo needs a description that says something', () => {
  assert.deepEqual(codes({ photo: photo('') }), ['no-alt']);
  assert.deepEqual(codes({ photo: photo('', true) }), []);
  for (const alt of ['IMG_2041.jpg', 'DSC0012', 'photo', 'red-bike.webp']) assert.deepEqual(codes({ photo: photo(alt) }), ['alt-is-file-name'], alt);
  for (const alt of ['A red bike', 'Photo of a red bike', 'Imagine']) assert.deepEqual(codes({ photo: photo(alt) }), [], alt);
});

test('tips: headings are in order, and real', () => {
  assert.deepEqual(codes(text(h(3, 'Small'), p('Words'))), ['starts-with-small-heading']);
  assert.deepEqual(codes(text(h(2, 'Large'), h(3, 'Small'), h(2, 'Large'))), []);
  assert.deepEqual(codes(text(p('Our prices', { bold: true }), p('From €5'))), ['bold-as-heading']);
  // A bold sentence, or a bold last line, isn't a heading.
  assert.deepEqual(codes(text(p('We are closed today.', { bold: true }), p('Sorry'), p('See you', { bold: true }))), []);
});

test('tips: a link says where it goes, in the language of the text', () => {
  const link = (words: string) => codes(text(p(words, { link: 'https://kade.example/a' })));
  for (const words of ['here', 'Click here!', 'READ MORE']) assert.deepEqual(link(words), ['vague-link'], words);
  assert.deepEqual(link('https://kade.example/a/b'), ['address-as-link']);
  assert.deepEqual(link('Here are our prices'), []);
  // "Hier" is a Dutch word, and this text is English.
  assert.deepEqual(link('hier'), []);
  // Half of it is bold: still one link.
  const two: TextPart = { type: 'paragraph', text: [{ text: 'See ', link: 'mailto:a@b.c' }, { text: 'more', bold: true, link: 'mailto:a@b.c' }] };
  assert.deepEqual(look(text(two)).map(({ words }) => words), ['See more']);
});

test('tips: capitals and long paragraphs', () => {
  assert.deepEqual(codes({ heading: 'WELCOME TO OUR SHOP' }), ['capitals']);
  assert.deepEqual(codes({ heading: 'BMW and KTM' }), []);
  assert.deepEqual(codes({ heading: '東京の自転車屋さんへようこそ' }), []);
  assert.deepEqual(codes({ intro: 'word '.repeat(101) }), ['long-text']);
  assert.deepEqual(codes({ intro: `${'word '.repeat(60)}\n\n${'word '.repeat(60)}` }), []);
});

test('tips: a tip knows its row, and strange data from the database breaks nothing', () => {
  const [tip] = look({ team: [{ id: 'noor', name: 'Noor', photo: photo('A portrait') }, { id: 'daan', name: 'Daan', photo: photo('') }] });
  assert.deepEqual([tip?.code, tip?.path, tip?.inside], ['no-alt', 'fields.team', { kind: 'row', id: 'daan', place: 2 }]);
  assert.deepEqual(look({ text: 'no blocks', photo: 7, team: [null], heading: {} }), []);
  assert.deepEqual(tipsIn(config, 'gone', {}), []);
});

test('tips: per language, and only where visitors can see it', () => {
  const fields = { heading: 'Welcome', intro: 'Hello', more: { href: '/a', label: 'Our prices' } };
  assert.deepEqual(look(fields), []);
  const nl = { slug: null, values: { title: 'Thuis', 'fields.more': { href: '/a', label: 'Klik hier' } }, madeFrom: {}, files: [], hidden: false };
  const tips = look(fields, { translations: { nl } });
  assert.deepEqual(tips.map(({ code, path }) => [code, path]).filter(([, path]) => !path!.startsWith('in/nl-BE')), [
    ['vague-link', 'in/nl/fields.more'],
    ['not-translated', 'in/nl/title'],
  ]);
  // Belgium shows the same gaps, and they are counted once.
  assert.equal(tips.filter(({ code }) => code === 'not-translated').length, 1);
});

test('tips: solved ones are gone from the changes, and still on the website', () => {
  const live = look({ photo: photo(''), heading: 'WELCOME TO OUR SHOP' });
  const draft = look({ photo: photo('A red bike'), heading: 'WELCOME TO OUR SHOP' });
  assert.equal(solvedIn(live, draft), 1);
  assert.equal(solvedIn([], draft), 0);
  assert.equal(new Set(live.map(keyOf)).size, 2);
});

test('route: a tip links to a row, in every language', () => {
  const place = { id: 'home', type: 'home' };
  assert.deepEqual(readRoute(to.accessibility, ['home'], []), { screen: 'accessibility' });
  assert.deepEqual(readRoute(to.edit(place, 'fields.team.daan'), ['home'], []), { screen: 'edit', place, at: 'fields.team.daan' });
  assert.deepEqual(readRoute(to.translate(place, 'nl', 'fields.more'), ['home'], []), { screen: 'translate', place, language: 'nl', at: 'fields.more' });
  assert.deepEqual(readRoute(to.translate(place, 'nl'), ['home'], []), { screen: 'translate', place, language: 'nl' });
});
