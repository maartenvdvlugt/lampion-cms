import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { test } from 'node:test';
import { field, newDraft, type Block } from '@lampion-cms/core';
import bikeShop from '../../../examples/bike-shop/lampion.config.ts';
import { whyClosed, withoutDot } from '../src/closed.ts';
import { BadFile, fitted, makeReady, visibleIn } from '../src/media-data.ts';
import { formLabel, keepsShorter, languageOf, replyLink } from '../src/messages-data.ts';
import { changedParts, difference, explain, inWords, labelOf, listOn, pagesOf, partsOf, pathOf, problemsIn, valuesOf, withEdits, wordsOf } from '../src/content.ts';
import { TEXTS, chooseLanguage, clock, weekday, withRegion } from '../src/texts.ts';
import { shownAt, together } from '../src/previewing.ts';
import { inviteLink, readInviteLink, readRoute, to } from '../src/route.ts';

const problemsOf = (page: string, fields: Record<string, unknown>) => {
  const draft = newDraft(bikeShop, page, { uid: 'a', now: 0 }, { fields });
  return problemsIn(bikeShop, page, draft).map((problem) => explain(TEXTS.en, partsOf(bikeShop, page), problem));
};

test('pages: only fixed pages, in the order of the config', () => {
  assert.deepEqual(pagesOf(bikeShop), ['home', 'repairs', 'contact', 'about', 'newsPage', 'bikesPage', 'clubPage']);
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
  const read = (hash: string) => readRoute(hash, ['home'], ['news']);
  const home = { id: 'home', type: 'home' };
  const post = { id: 'a-1', type: 'news' };
  assert.deepEqual(read(''), { screen: 'pages' });
  assert.deepEqual(read('#/pages/gone'), { screen: 'pages' });
  assert.deepEqual(read('#/lists/gone/a-1'), { screen: 'pages' });
  assert.deepEqual(read('#/lists/news/a.b/check'), { screen: 'list', list: 'news' });
  assert.deepEqual(read(to.list('news')), { screen: 'list', list: 'news' });
  for (const place of [home, post]) {
    assert.deepEqual(read(to.edit(place)), { screen: 'edit', place });
    assert.deepEqual(read(to.edit(place, 'fields.hours')), { screen: 'edit', place, at: 'fields.hours' });
    assert.deepEqual(read(to.check(place)), { screen: 'check', place });
    assert.deepEqual(read(to.version(place, 'v1')), { screen: 'version', place, version: 'v1' });
  }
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
    : typeof value === 'function' ? [[at, String(value('A', 2, 'B'))], [`${at} 1`, String(value('1', 1, 'B'))]]
    : Object.entries(value as object).flatMap(([key, part]) => flat(part, `${at}.${key}`));
  const english = Object.fromEntries(flat(TEXTS.en));
  // Words that are the same in both languages.
  const same = ['.direction', '.media.title', '.settings.plans.spark.name', '.settings.plans.blaze.name', '.people.team', '.menu.title', '.updates.version', '.updates.version 1', '.pages.status', '.edit.inGoogle', '.field.open', '.block.link', '.tips.tip', '.tips.tips', '.tips.count', '.tips.count 1'];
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

test('items: every problem is named at once, also without an address', () => {
  assert.deepEqual(problemsOf('news', {}), ['Title is empty.', 'Date is empty.', 'Text is empty.']);
  assert.deepEqual(problemsIn(bikeShop, 'a', { ...newDraft(bikeShop, 'bikes', { uid: 'a', now: 0 }, { title: '!' }), fields: { price: { amount: 1, currency: 'EUR' } } }), [
    { path: 'slug', code: 'bad-slug' },
  ]);
  assert.equal(pathOf(bikeShop, 'news', 'spring'), '/news/spring');
  assert.equal(pathOf(bikeShop, 'news', ''), null);
  assert.equal(listOn(bikeShop, 'newsPage'), 'news');
  assert.equal(listOn(bikeShop, 'home'), undefined);
});

test('facts: written the way the language does it', () => {
  const german = { ...TEXTS.en, locale: 'de-DE' };
  const { fields } = bikeShop.types.news;
  assert.equal(inWords(TEXTS.en, fields.date, '2027-03-01'), '1 March 2027');
  assert.equal(inWords(TEXTS.en, fields.topic, 'rides'), 'Rides');
  assert.equal(inWords(german, field.number({ label: 'x' }), 1250.5), '1.250,5');
  assert.equal(inWords(TEXTS.en, field.price({ label: 'x' }), { amount: 1250, currency: 'EUR' }), '€1,250.00');
  assert.equal(inWords(TEXTS.en, fields.date, null), '');
  const address = { street: 'Kade 1', postalCode: '1000 AA', city: 'Amsterdam', region: '', country: '' };
  assert.equal(inWords(TEXTS.en, field.address({ label: 'x' }), address), 'Kade 1, 1000 AA Amsterdam');
  const named = { ...bikeShop, types: { ...bikeShop.types, news: { ...bikeShop.types.news, titleLabel: 'Headline' } } };
  assert.equal(labelOf(TEXTS.en, partsOf(named, 'news')[0]!), 'Headline');
  assert.equal(labelOf(TEXTS.en, partsOf(bikeShop, 'news')[0]!), 'Title');
});

test('the admin stays closed inside another website, and on the address of the website', () => {
  const view = (top: unknown, origin = 'https://admin.example.com') => ({ self: 1, top, location: { origin } });
  const website = 'https://example.com/shop';
  assert.equal(whyClosed(view(1), website), null);
  assert.equal(whyClosed(view(2), website), 'framed');
  assert.equal(whyClosed(view(1, 'https://example.com'), website), 'sameAddress');
});

test('an address with a dot at the end goes to the one without it', () => {
  const at = (href: string) => withoutDot(new URL(href));
  assert.equal(at('https://admin.example.com./#/pages/home'), 'https://admin.example.com/#/pages/home');
  assert.equal(at('http://localhost.:5173/?a=1'), 'http://localhost:5173/?a=1');
  assert.equal(at('https://admin.example.com/#/a.'), null);
});

test('preview: what goes along with a page is not published, public, and has no page of its own', () => {
  const by = { uid: 'noor', now: 1 };
  const row = (type: string, id: string, more: object = {}, live: object | null = null) => {
    const draft = { ...newDraft(bikeShop, type, by, { title: id, fields: { text: 'Good' } }), ...more };
    return { id, draft, live: live && ({ ...draft, ...live } as never) };
  };
  const rows = [
    row('reviews', 'new'),
    row('reviews', 'changed', {}, { title: 'Before' }),
    row('reviews', 'same', {}, {}),
    row('reviews', 'binned', { deletedAt: 1 }),
    row('reviews', 'for-members', { audience: 'members' }),
    row('news', 'post'),
  ];
  const copies = together(bikeShop, rows);
  assert.deepEqual(copies.map(({ id }) => id), ['new', 'changed']);
  assert.deepEqual(Object.keys(copies[0]!.data).sort(), ['audience', 'description', 'fields', 'searchTitle', 'section', 'slug', 'title', 'translations', 'type']);
  // The website refuses a request that is too big.
  const big = Array.from({ length: 20 }, (_, i) => row('reviews', `big-${i}`, { fields: { text: 'x'.repeat(50_000) } }));
  assert.ok(JSON.stringify(together(bikeShop, big)).length < 510_000);
  assert.equal(shownAt(bikeShop, 'reviews', null), '/');
  assert.equal(shownAt(bikeShop, 'reviews', null, 'nl'), '/nl');
  assert.equal(shownAt(bikeShop, 'news', 'a', 'nl'), '/nl/nieuws/a');
});

test('the link of an invitation survives strange addresses, and people open nothing extra with it', () => {
  const invite = { code: 'a'.repeat(32), email: 'a+b/c#d@x.nl' };
  const link = inviteLink('https://admin.example.com/#/people', invite);
  assert.ok(link.startsWith('https://admin.example.com/#/join/'));
  assert.deepEqual(readInviteLink(new URL(link).hash), invite);
  assert.equal(readInviteLink(`#/join/${invite.code}/%zz`)?.email, '');
  for (const hash of ['', '#/', '#/join/short', '#/join/../../x', '#/pages/home']) assert.equal(readInviteLink(hash), null);
  for (const screen of ['people', 'settings']) {
    assert.equal(readRoute(`#/${screen}`, [], []).screen, 'pages');
    assert.equal(readRoute(`#/${screen}`, [], [], true).screen, screen);
  }
  assert.equal(readRoute('#/media', [], []).screen, 'media');
  assert.equal(readRoute('#/messages', [], [], true).screen, 'pages');
  assert.equal(readRoute('#/messages', [], [], false, true).screen, 'messages');
});

test('messages: what a stranger stored can not break the screen or the reply', () => {
  assert.equal(
    replyLink('ann@example.com?bcc=all@example.com&body=x', 'Kade & Co'),
    'mailto:ann%40example.com%3Fbcc%3Dall%40example.com%26body%3Dx?subject=Kade%20%26%20Co',
  );
  assert.equal(formLabel(bikeShop, { form: 'contact' }), 'Contact form');
  for (const form of ['gone', 'constructor', '__proto__']) assert.equal(formLabel(bikeShop, { form }), undefined);
  assert.equal(languageOf(bikeShop, { language: 'nl' }), 'nl');
  // A browser can't name this language, and fails on it.
  assert.equal(languageOf(bikeShop, { language: 'en-abcdefgh-abcdefgh' }), undefined);
  assert.equal(languageOf({ ...bikeShop, site: { ...bikeShop.site, otherLanguages: {} } }, { language: 'en' }), undefined);
});

test('messages: an owner hears it when a choice deletes messages', () => {
  assert.ok(keepsShorter(90, 30));
  assert.ok(keepsShorter(null, 365));
  for (const [now, next] of [[30, 90], [90, 90], [365, null], [null, null]] as const) assert.ok(!keepsShorter(now, next));
});

test('photos: made smaller without changing their shape, and never larger', () => {
  assert.deepEqual(fitted(4000, 3000), { width: 2400, height: 1800 });
  assert.deepEqual(fitted(3000, 6000), { width: 1200, height: 2400 });
  assert.deepEqual(fitted(800, 600), { width: 800, height: 600 });
  assert.deepEqual(fitted(20000, 1), { width: 2400, height: 1 });
});

test('photos: an editor can only choose what the readers of the page may see', () => {
  const all = ['public', 'members', 'gold'].map((audience) => ({ audience }));
  assert.deepEqual(all.filter(visibleIn('public')), [{ audience: 'public' }]);
  assert.deepEqual(all.filter(visibleIn('members')), [{ audience: 'public' }, { audience: 'members' }]);
});

test('who sees it: only asked when visitors can log in', () => {
  const audience = (config: typeof bikeShop | Omit<typeof bikeShop, 'visitors'>) => partsOf(config, 'about').find(({ path }) => path === 'audience');
  const part = audience(bikeShop)!;
  const { visitors: _, ...without } = bikeShop;
  assert.equal(audience(without), undefined);
  assert.equal(labelOf(TEXTS.en, part), 'Who sees this?');
  assert.equal('audience' in valuesOf(without, 'about', null), false);
  assert.equal(valuesOf(bikeShop, 'about', null).audience, 'public');
  assert.equal(valuesOf(bikeShop, 'clubPage', null).audience, 'members');
});

test('a file that only has the name of a PDF is refused', async () => {
  const file = (text: string) => new File([text], 'prices.pdf', { type: 'application/pdf' });
  assert.equal((await makeReady(file('%PDF-1.7'))).kind, 'pdf');
  await assert.rejects(makeReady(file('<script>alert(1)</script>')), BadFile);
});
