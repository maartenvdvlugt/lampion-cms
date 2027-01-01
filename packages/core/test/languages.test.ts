import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  accountPath, alternatesOf, changedDraft, countryOf, currencyOf, defineConfig, directionOf, field, formatsOf, inTitleOrder, isUpToDate,
  languageOfPath, newDraft, parseItem, publication, restoredDraft, slugKeys, toTranslate, withTranslation,
  type Changes, type Config, type Draft, type TranslationChanges,
} from '../src/index.ts';

const text = (label: string, localized?: boolean) =>
  field.text({ label, ...(localized !== undefined && { localized }) });
const config = defineConfig({
  site: {
    name: 'Kade',
    url: 'https://kade.example',
    language: 'nl-NL',
    currency: 'EUR',
    timeZone: 'Europe/Amsterdam',
    otherLanguages: { 'nl-BE': {}, de: {}, 'en-GB': { currency: 'GBP' }, ar: {} },
  },
  types: {
    contact: {
      label: 'Contact',
      amount: 'one',
      path: '/contact',
      paths: { de: '/kontakt', ar: '/اتصال' },
      fields: {
        heading: field.text({ label: 'Heading', required: true }),
        brand: text('Brand', false),
        phone: field.phone({ label: 'Phone' }),
        localPhone: field.phone({ label: 'Phone', localized: true }),
        hours: field.openingHours({ label: 'Hours' }),
        localHours: field.openingHours({ label: 'Hours', localized: true }),
        photo: field.image({ label: 'Photo' }),
        localPhoto: field.image({ label: 'Photo', localized: true }),
      },
    },
    bikes: {
      label: 'Bikes',
      amount: 'many',
      path: '/bikes/:slug',
      fields: {
        price: field.price({ label: 'Price', localized: true }),
        deposit: field.price({ label: 'Deposit' }),
        parts: field.list({ label: 'Parts', itemLabel: 'part', fields: { name: text('Name'), count: field.number({ label: 'How many' }) } }),
      },
    },
    reviews: { label: 'Reviews', amount: 'many', fields: { text: field.longText({ label: 'Text' }) } },
  },
});
const plain: Config = config;
const by = { uid: 'noor', now: 1 };
const start = (type: string, content: Changes) => newDraft<number>(plain, type, by, content);
const translate = (draft: Draft<number>, language: string, changes: TranslationChanges) =>
  changedDraft(plain, draft, { translations: withTranslation(plain, plain.types[draft.type]!, draft, language, changes) }, by);
const states = (draft: Draft, language: string) =>
  Object.fromEntries(toTranslate(plain, plain.types[draft.type]!, draft, language).map(({ path, state }) => [path, state]));
const photo = (name: string) => ({ source: 'upload', path: `media/public/${name.repeat(20)}.jpg`, alt: `Foto ${name}`, decorative: false });
const euros = (amount: number) => ({ amount, currency: 'EUR' });

const contact = start('contact', {
  title: 'Contact',
  description: 'Bel ons',
  fields: {
    heading: 'Kom langs', brand: 'Kade', phone: '020 123', localPhone: '020 123', photo: photo('a'), localPhoto: photo('b'),
    hours: { monday: [{ from: '09:00', to: '17:00' }] }, localHours: { monday: [{ from: '09:00', to: '17:00' }] },
  },
});
const bike = start('bikes', {
  title: 'Groene fiets',
  fields: {
    price: euros(100), deposit: euros(20),
    parts: [{ id: 'a', name: 'Bel', count: 1 }, { id: 'b', name: 'Slot', count: 2 }],
  },
});

test('languages: one language works as if the others do not exist', () => {
  const one = defineConfig({ site: { name: 'x', url: 'https://x.example', language: 'nl' }, types: { home: { label: 'Home', amount: 'one', path: '/', fields: {} } } });
  const draft = newDraft(one, 'home', by);
  const { item, problems } = parseItem(one, 'home', draft);
  assert.deepEqual(draft.translations, {});
  assert.deepEqual([problems, item?.path, item?.languages, item?.untranslated], [[], '/', [{ language: 'nl', path: '/' }], []]);
  assert.deepEqual(alternatesOf(one, item!), []);
  // Also when the whole field is missing.
  const { translations: _, ...old } = draft;
  assert.equal(parseItem(one, 'home', old).item?.path, '/');
});

test('languages: an item is only in a language when its title is translated', () => {
  const gone = parseItem(config, 'contact', contact, 'de');
  assert.deepEqual([gone.item, gone.problems], [null, [{ path: 'language', code: 'not-in-language' }]]);
  assert.equal(parseItem(config, 'contact', contact, 'fr').item, null);
  assert.equal(parseItem(config, 'contact', contact, '__proto__').item, null);
  const half = translate(contact, 'de', { values: { 'fields.heading': 'Komm vorbei' } });
  assert.equal(parseItem(config, 'contact', half, 'de').item, null);

  const { item, problems } = parseItem(config, 'contact', translate(half, 'de', { values: { title: 'Kontakt' } }), 'de');
  assert.deepEqual(problems, []);
  assert.ok(item?.type === 'contact');
  assert.deepEqual([item.language, item.path, item.title, item.fields.heading], ['de', '/de/kontakt', 'Kontakt', 'Komm vorbei']);
  // Facts come from the main language, and nothing says that they need a translation.
  assert.deepEqual([item.fields.brand, item.fields.phone, item.fields.hours.monday.length, item.fields.localHours.monday.length], ['Kade', '020 123', 1, 1]);
  assert.deepEqual(item.untranslated, ['description', 'fields.photo.alt', 'fields.localPhoto']);

  const found = translate({ ...half, searchTitle: 'Fietsen' }, 'de', { values: { title: 'Kontakt' } });
  assert.equal(parseItem(config, 'contact', found, 'de').item?.searchTitle, 'Fietsen');
  assert.ok(parseItem(config, 'contact', found, 'de').item?.untranslated.includes('searchTitle'));
  assert.equal(parseItem(config, 'contact', translate(found, 'de', { values: { searchTitle: 'Räder' } }), 'de').item?.searchTitle, 'Räder');
});

test('languages: a region only needs what is different there', () => {
  const { item } = parseItem(config, 'contact', contact, 'nl-BE');
  assert.ok(item?.type === 'contact');
  assert.deepEqual([item.path, item.title, item.untranslated], ['/nl-be/contact', 'Contact', []]);
  const belgian = translate(contact, 'nl-BE', { values: { 'fields.localHours': { tuesday: [{ from: '10:00', to: '12:00' }] }, 'fields.hours': {} } });
  const there = parseItem(config, 'contact', belgian, 'nl-BE').item;
  assert.ok(there?.type === 'contact');
  assert.equal(there.fields.localHours.tuesday.length, 1);
  // The developer decided that `hours` is the same everywhere.
  assert.equal(there.fields.hours.monday.length, 1);
  assert.equal(parseItem(config, 'contact', translate(contact, 'nl-BE', { hidden: true }), 'nl-BE').item, null);
  assert.equal(parseItem(config, 'contact', translate(contact, 'nl-BE', { hidden: true })).item?.languages.length, 1);
});

test('prices: another country can have its own price, and never gets the wrong currency', () => {
  const british = translate(bike, 'en-GB', { values: { title: 'Green bike' } });
  const before = parseItem(config, 'b', british, 'en-GB').item;
  assert.ok(before?.type === 'bikes');
  assert.deepEqual(before.fields.price, euros(100));
  assert.ok(before.untranslated.includes('fields.price'));
  assert.ok(!before.untranslated.includes('fields.deposit'));

  const priced = translate(british, 'en-GB', { values: { 'fields.price': { amount: 89.5, currency: 'GBP' }, 'fields.deposit': euros(1) } });
  const after = parseItem(config, 'b', priced, 'en-GB').item;
  assert.ok(after?.type === 'bikes');
  assert.deepEqual([after.fields.price, after.fields.deposit], [{ amount: 89.5, currency: 'GBP' }, euros(20)]);
  assert.ok(!after.untranslated.includes('fields.price'));
  // The same currency needs nothing.
  assert.deepEqual(parseItem(config, 'b', bike, 'nl-BE').item?.untranslated, []);
});

test('lists: a translation belongs to a row, also when rows move', () => {
  const german = translate(bike, 'de', { values: { title: 'Rad', 'fields.parts.b.name': 'Schloss' } });
  const moved = changedDraft(plain, german, { fields: { ...german.fields, parts: [{ id: 'b', name: 'Slot', count: 3 }, { id: 'c', name: 'Lamp', count: 1 }] } }, by);
  const { item } = parseItem(config, 'b', moved, 'de');
  assert.ok(item?.type === 'bikes');
  assert.deepEqual(item.fields.parts, [{ id: 'b', name: 'Schloss', count: 3 }, { id: 'c', name: 'Lamp', count: 1 }]);
  assert.deepEqual(item.untranslated, ['fields.parts.c.name']);
});

test('translating: what is missing, out of date or done', () => {
  const german = translate(contact, 'de', { values: { title: 'Kontakt', 'fields.heading': 'Komm vorbei', description: '' } });
  assert.deepEqual(states(german, 'de'), {
    title: 'done', description: 'done', 'fields.heading': 'done', 'fields.localPhone': 'same', 'fields.localHours': 'same',
    'fields.photo.alt': 'missing', 'fields.localPhoto': 'missing',
  });
  const changed = changedDraft(plain, german, { fields: { ...german.fields, heading: 'Kom gauw langs' } }, by);
  assert.equal(states(changed, 'de')['fields.heading'], 'outdated');
  // "Still right": the same translation again.
  assert.equal(states(translate(changed, 'de', { values: { 'fields.heading': 'Komm vorbei' } }), 'de')['fields.heading'], 'done');
  assert.equal(states(translate(changed, 'de', { values: { 'fields.heading': undefined } }), 'de')['fields.heading'], 'missing');
  assert.equal(states(contact, 'nl-BE').title, 'same');
  assert.equal(states(bike, 'en-GB')['fields.price'], 'missing');
  // Firestore gives names back in another order. That isn't a change.
  const own = { values: { 'fields.localHours': {} } };
  const shuffled = { ...translate(contact, 'de', own), fields: { ...contact.fields, localHours: { monday: [{ to: '17:00', from: '09:00' }] } } };
  assert.equal(states(shuffled, 'de')['fields.localHours'], 'done');
  for (const language of ['nl-NL', 'fr']) assert.throws(() => translate(contact, language, {}));
});

test('translating: strange stored data never breaks a page', () => {
  for (const translations of [null, 7, [], { de: null }, { de: { values: 7, slug: 7 } }, { de: { values: [], madeFrom: 3 } }]) {
    const raw = { ...contact, translations };
    assert.equal(parseItem(config, 'contact', raw).item?.title, 'Contact');
    assert.equal(parseItem(config, 'contact', raw, 'de').item, null);
    toTranslate(plain, plain.types.contact!, raw, 'de');
  }
  const wrong = { ...bike, translations: { de: { slug: null, values: { title: 'x', 'fields.price': '<script>', 'fields.parts.a.name': { a: 1 } } } } };
  const { item, problems } = parseItem(config, 'b', wrong, 'de');
  assert.ok(item?.type === 'bikes');
  assert.deepEqual([item.fields.price, item.fields.parts[0]?.name, problems.length], [null, '', 2]);
  assert.equal(parseItem(config, 'b', { ...bike, translations: { de: { slug: '../x', values: { title: 'x' } } } }, 'de').problems[0]?.code, 'bad-slug');
});

test('publishing: one language at a time', () => {
  const ids = { item: 'b', version: 'v' };
  const draft = translate(translate(bike, 'de', { slug: 'rad', values: { title: 'Rad' } }), 'en-GB', { values: { title: 'Bike' } });
  const live = publication(draft, null, ids, by, { translations: ['de'] }).published;
  assert.deepEqual([Object.keys(live.translations), live.slugs, isUpToDate(draft, live)], [['de'], ['groene-fiets', 'de/rad'], false]);

  const next = translate(changedDraft(plain, draft, { title: 'Rode fiets', slug: 'rood' }, by), 'de', { slug: 'neues-rad', values: { title: 'Neu' } });
  const german = publication(next, live, ids, by, { main: false, translations: ['de'] });
  assert.deepEqual([german.published.title, german.published.translations.de?.values.title], ['Groene fiets', 'Neu']);
  assert.deepEqual(german.published.slugs, ['groene-fiets', 'de/neues-rad', 'de/rad']);
  assert.deepEqual(german.version.translations, german.published.translations);

  const main = publication(next, live, ids, by, { translations: [] }).published;
  assert.deepEqual([main.title, main.translations.de?.values.title], ['Rode fiets', 'Rad']);
  assert.equal(isUpToDate(next, publication(next, live, ids, by).published), true);
  assert.throws(() => publication(next, null, ids, by, { main: false }));

  // An old version has no English yet. What was written since then stays in the draft.
  const back = restoredDraft(plain, next, german.version, by);
  assert.deepEqual(Object.keys(back.translations).sort(), ['de', 'en-GB']);
});

test('publishing: what visitors can not see in a language is never on the website', () => {
  const ids = { item: 'b', version: 'v' };
  const secret = (content: unknown) => JSON.stringify(content).includes('Geheim');
  // Without a title, and left out. Two ways in which visitors can't see it.
  const untitled = translate(bike, 'de', { slug: 'geheim', values: { description: 'Geheim' } });
  const leftOut = translate(untitled, 'de', { hidden: true, values: { title: 'Geheim' } });
  // A main language that someone took out of the config.
  const unknown = changedDraft(plain, bike, { translations: { fr: { slug: null, values: { title: 'Geheim' }, madeFrom: {}, files: [], hidden: false } } }, by);
  for (const draft of [untitled, leftOut, unknown]) {
    assert.equal(secret(draft), true);
    const { published, version } = publication(draft, null, ids, by);
    assert.deepEqual([secret(published), secret(version), 'resting' in published, 'resting' in version], [false, false, false, false]);
    assert.equal(parseItem(config, 'b', published, 'de').item, null);
  }
  assert.equal(publication(leftOut, null, ids, by).published.translations.de?.hidden, true);

  // Taking a language off the website never waits until someone chooses that language.
  const visible = translate(leftOut, 'de', { hidden: false });
  const live = publication(visible, null, ids, by).published;
  assert.equal(secret(live), true);
  const without = translate(visible, 'de', { hidden: true });
  for (const what of [{ translations: [] }, { main: false, translations: ['en-GB'] }]) {
    const { published, version } = publication(without, live, ids, by, what);
    assert.deepEqual([secret(published), secret(version), published.translations.de], [false, false, { slug: null, values: {}, madeFrom: {}, files: [], hidden: true }]);
  }
  // Also when something else than Lampion stored the draft, or what is on the website.
  const whole = { ...without, translations: { de: { ...live.translations.de!, hidden: true } } };
  assert.equal(secret(publication(whole, { ...live, translations: whole.translations }, ids, by, { translations: [] }).published), false);

  // Nothing is lost: it is still there to translate, after every save, and when it is shown again.
  const german = (draft: Draft) => toTranslate(plain, plain.types.bikes!, draft, 'de').find(({ path }) => path === 'title')?.value;
  assert.equal(german(changedDraft(plain, leftOut, { title: 'Andere fiets' }, by)), 'Geheim');
  const shown = translate(leftOut, 'de', { hidden: false });
  assert.deepEqual([german(shown), shown.resting, secret(publication(shown, null, ids, by).published)], ['Geheim', {}, true]);

  // An old version where it was left out has no text, so the draft keeps its own.
  const back = restoredDraft(plain, shown, publication(leftOut, null, ids, by).version, by);
  assert.deepEqual([german(back), back.translations.de?.hidden, secret(back.translations)], ['Geheim', true, false]);
});

test('addresses: found in every language, and by search engines', () => {
  const draft = translate(contact, 'de', { values: { title: 'Kontakt' } });
  const { item } = parseItem(config, 'contact', translate(draft, 'ar', { values: { title: 'اتصال' } }));
  assert.deepEqual(alternatesOf(plain, item!), [
    { hreflang: 'nl-NL', href: 'https://kade.example/contact' },
    { hreflang: 'nl-BE', href: 'https://kade.example/nl-be/contact' },
    { hreflang: 'de', href: 'https://kade.example/de/kontakt' },
    { hreflang: 'ar', href: `https://kade.example/ar/${encodeURIComponent('اتصال')}` },
    { hreflang: 'x-default', href: 'https://kade.example/contact' },
  ]);
  assert.deepEqual(languageOfPath(plain, '/de/kontakt'), { language: 'de', path: '/kontakt' });
  assert.deepEqual(languageOfPath(plain, '/de'), { language: 'de', path: '/' });
  assert.deepEqual(languageOfPath(plain, '/deals'), { language: 'nl-NL', path: '/deals' });
  assert.deepEqual(slugKeys(plain, 'nl-NL', 'rad'), ['rad']);
  assert.deepEqual(slugKeys(plain, 'de', 'rad'), ['rad', 'de/rad']);
  const review = parseItem(config, 'r', start('reviews', { title: 'Top' }));
  assert.deepEqual([review.item?.path, alternatesOf(plain, review.item!)], [null, []]);
});

test('formats: follow the language and the country', () => {
  const nl = formatsOf(plain, 'nl-NL');
  const gb = formatsOf(plain, 'en-GB');
  assert.equal(nl.date('2027-03-04'), '4 maart 2027');
  assert.equal(nl.price({ amount: 12.5, currency: 'EUR' }).replace(/\s/g, ' '), '€ 12,50');
  assert.equal(nl.price(euros(12)).replace(/\s/g, ' '), '€ 12');
  assert.equal(gb.price({ amount: 1234.5, currency: 'GBP' }), '£1,234.50');
  assert.deepEqual([gb.day('monday'), nl.day('sunday', 'short')], ['Monday', 'zo']);
  assert.equal(nl.time('17:30'), '17:30');
  assert.equal(nl.moment(new Date('2027-01-01T23:30:00Z')), '2 januari 2027');
  assert.deepEqual(['de', 'nl-NL', 'ar'].map(nl.languageName), ['Deutsch', 'Nederlands (Nederland)', 'العربية']);

  // English on a Dutch website: no American dates.
  const english = defineConfig({ site: { name: 'x', url: 'https://x.example', language: 'nl', country: 'NL', otherLanguages: { en: {}, 'en-US': { timeZone: 'America/New_York' } } }, types: {} });
  const date = (language: string) => formatsOf(english, language).date('2027-03-04', { dateStyle: 'short' });
  assert.deepEqual([date('en'), date('en-US')], ['04/03/2027', '3/4/27']);
  assert.equal(formatsOf(english, 'en-US').time('17:30').replace(/\s/g, ' '), '5:30 PM');
  assert.deepEqual(['nl', 'en', 'en-US'].map((one) => countryOf(english, one)), ['NL', 'NL', 'US']);
  assert.deepEqual([currencyOf(plain, 'de'), currencyOf(plain, 'en-GB')], ['EUR', 'GBP']);
  assert.deepEqual(['ar', 'he', 'fa', 'nl', 'zh-Hant'].map(directionOf), ['rtl', 'rtl', 'rtl', 'ltr', 'ltr']);
});

test('lists: A to Z is different per language', () => {
  const sorted = (language: string) => inTitleOrder(['Z', 'Ä', 'B'].map((title) => ({ title })), language).map(({ title }) => title).join('');
  assert.deepEqual([sorted('de'), sorted('sv')], ['ÄBZ', 'BZÄ']);
});

test('config: mistakes in languages are explained', () => {
  const page = { label: 'x', amount: 'one', fields: {} } as const;
  const attempt = (site: object, types: object = {}) => {
    try {
      defineConfig({ site: { name: 'x', url: 'https://x.example', language: 'nl', ...site }, types } as Config);
      return '';
    } catch (error) {
      return (error as Error).message;
    }
  };
  assert.equal(attempt({ otherLanguages: { de: {}, 'zh-Hant': {} } }, { a: { ...page, path: '/a', paths: { de: '/ä' } } }), '');
  for (const [site, types, says] of [
    [{ language: 'dutch please' }, {}, 'site.language has "dutch please"'],
    [{ otherLanguages: { 'nl-be': {} } }, {}, 'Did you mean "nl-BE"?'],
    [{ otherLanguages: { nl: {} } }, {}, 'that is the main language already'],
    [{ currency: 'euro' }, {}, 'site.currency is "euro"'],
    [{ country: 'Netherlands' }, {}, 'site.country is "Netherlands"'],
    [{ otherLanguages: { de: { timeZone: 'Berlin' } } }, {}, 'otherLanguages.de.timeZone is "Berlin"'],
    [{ otherLanguages: { de: {} } }, { a: { ...page, path: '/de/a' } }, 'starts with "/de"'],
    [{}, { a: { ...page, path: '/a', paths: { de: '/a' } } }, 'isn\'t in site.otherLanguages'],
    [{ otherLanguages: { de: {} } }, { a: { ...page, path: '/a', paths: { de: 'b' } } }, 'paths.de is "b"'],
    [{ otherLanguages: { de: {} } }, { a: { ...page, path: '/a', paths: { de: '/b' } }, b: { ...page, path: '/b' } }, 'in "de"'],
    [{}, { a: { ...page, fields: { p: field.list({ label: 'x', itemLabel: 'x', fields: { p: field.price({ label: 'x' }) } }) } } }, 'site.currency is needed'],
  ] as const) {
    assert.ok(attempt(site, types).includes(says), `${says}\n${attempt(site, types)}`);
  }
});

test('visitors log in at an address in their own language', () => {
  assert.equal(accountPath(config, 'nl-NL'), null);
  const open = defineConfig({ ...config, visitors: { account: '/mijn-account' } });
  assert.equal(accountPath(open, 'nl-NL'), '/mijn-account');
  assert.equal(accountPath(open, 'de'), '/de/mijn-account');
});
