/** What a website can read without a login, in one language and in more. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { doc, serverTimestamp, writeBatch } from 'firebase/firestore';
import { defineConfig, field, newDraft, publication, sectionOf, withTranslation, type Changes, type Config } from '../../packages/core/src/index.ts';
import { createWebsite } from '../../packages/website/src/index.ts';
import { setUp, withoutRules } from './helpers.ts';

setUp();

const config = defineConfig({
  site: { name: 'Fietsen', url: 'https://fietsen.example', language: 'nl', otherLanguages: { de: {}, ar: {} } },
  types: {
    start: { label: 'Home', amount: 'one', path: '/', fields: {} },
    visit: { label: 'Contact', amount: 'one', path: '/contact', paths: { de: '/kontakt' }, fields: { hours: field.openingHours({ label: 'Open' }) } },
    blog: {
      label: 'Nieuws', amount: 'many', path: '/nieuws/:slug', paths: { de: '/neues/:slug' }, order: { field: 'date', first: 'highest' },
      fields: { date: field.date({ label: 'Datum' }), text: field.longText({ label: 'Tekst' }) },
    },
    products: { label: 'Fietsen', amount: 'many', path: '/fietsen/:slug', order: 'by hand', fields: {} },
    club: { label: 'Club', amount: 'many', path: '/club/:slug', audience: 'members', fields: {} },
  },
});
const website = createWebsite(config, {
  firebase: { projectId: 'demo-lampion' },
  local: { host: '127.0.0.1', firestorePort: 8080 },
});

type Words = { title: string; slug?: string };
/** `before` is what was published earlier, and `languages` what is translated. */
type New = { type: string; id: string; before?: Changes; languages?: Record<string, Words> } & Omit<Changes, 'translations'>;
/** Puts items on the website. */
const publish = (...items: New[]) =>
  withoutRules(async (db) => {
    const batch = writeBatch(db);
    const by = { uid: 'owner', now: serverTimestamp() as unknown };
    for (const { type, id, before, languages = {}, ...changes } of items) {
      let draft = newDraft(config as Config, type, by, changes);
      for (const [language, { title, slug = null }] of Object.entries(languages)) {
        draft = { ...draft, translations: withTranslation(config, config.types[type as 'blog'], draft, language, { slug, values: { title } }) };
      }
      const make = (what: typeof draft, last: Parameters<typeof publication>[1]) =>
        publication(what, last, { item: id, version: `version-of-${id}-12345` }, by).published;
      batch.set(doc(db, 'published', id), make(draft, before ? make(newDraft(config as Config, type, by, before), null) : null));
    }
    await batch.commit();
  });
const titles = (items: { title: string }[]) => items.map(({ title }) => title);

test('a page, in each language that it is in', async () => {
  await publish({ type: 'visit', id: 'visit', title: 'Contact', languages: { de: { title: 'Kontakt' } } });
  assert.equal((await website.one('visit'))?.title, 'Contact');
  assert.equal((await website.one('visit', 'de'))?.path, '/de/kontakt');
  assert.equal(await website.one('visit', 'ar'), null);
  assert.equal(await website.one('start'), null);
  assert.equal((await website.at('/contact/'))?.item?.language, 'nl');
  assert.equal((await website.at(`/contact${'/'.repeat(100_000)}`))?.item?.id, 'visit');
  assert.equal((await website.at('/de/kontakt'))?.item?.title, 'Kontakt');
  for (const path of ['/kontakt', '/de/contact', '/ar/contact', '/nl/contact', '/', '//', `/${'/'.repeat(100_000)}a`, '/%', '/contact/more']) {
    assert.equal(await website.at(path), null, path);
  }
});

test('items of a list, also with letters that are not Latin', async () => {
  await publish({
    type: 'blog', id: 'opening', title: 'Wij zijn open', slug: 'open',
    languages: { de: { title: 'Wir sind offen', slug: 'offen' }, ar: { title: 'نحن مفتوحون', slug: 'نحن-مفتوحون' } },
  });
  assert.equal((await website.at('/nieuws/open'))?.item?.id, 'opening');
  assert.equal((await website.at('/de/neues/offen'))?.item?.title, 'Wir sind offen');
  // A browser sends it with %-codes, and a framework may have read those already.
  for (const path of ['/ar/nieuws/نحن-مفتوحون', encodeURI('/ar/nieuws/نحن-مفتوحون')]) {
    assert.equal((await website.at(path))?.item?.language, 'ar', path);
  }
  assert.equal(await website.at('/nieuws/offen'), null);
  // The Dutch address in the German part: the visitor goes to the German one.
  assert.deepEqual(await website.at('/de/neues/open'), { item: null, movedTo: '/de/neues/offen' });
});

test('an old address says where the page is now', async () => {
  await publish({ type: 'blog', id: 'sale', title: 'Uitverkoop', slug: 'korting', before: { title: 'Uitverkoop', slug: 'uitverkoop' } });
  assert.deepEqual(await website.at('/nieuws/uitverkoop'), { item: null, movedTo: '/nieuws/korting' });
  assert.equal((await website.at('/nieuws/korting'))?.movedTo, null);
});

test('lists: every item, in order, and the newest few in one language', async () => {
  const day = (n: number) => `2026-${String(1 + Math.floor(n / 28)).padStart(2, '0')}-${String(1 + (n % 28)).padStart(2, '0')}`;
  // More than one answer of Firestore holds, and some on the same day.
  const posts = Array.from({ length: 120 }, (_, n) => ({
    type: 'blog', id: `post-${n}`, title: `Post ${n}`, slug: `post-${n}`, fields: { date: day(n - (n % 3)) },
    ...(n % 40 === 0 && { languages: { de: { title: `Beitrag ${n}`, slug: `beitrag-${n}` } } }),
  }));
  await publish(...posts);
  const all = await website.many('blog');
  assert.equal(new Set(all.map(({ id }) => id)).size, 120);
  const dates = all.map(({ fields }) => fields.date!);
  assert.deepEqual(dates, dates.toSorted().reverse());
  assert.equal((await website.many('blog', { limit: 3 })).length, 3);
  // The German ones are far apart, so the first answer isn't enough.
  assert.deepEqual(titles(await website.many('blog', { language: 'de', limit: 2 })), ['Beitrag 80', 'Beitrag 40']);
  assert.deepEqual(titles(await website.many('blog', { language: 'de' })), ['Beitrag 80', 'Beitrag 40', 'Beitrag 0']);

  const addresses = await website.addresses();
  assert.equal(addresses.length, 123);
  assert.ok(addresses.every(({ publishedAt }) => !Number.isNaN(publishedAt.getTime())));
});

test('an order by hand', async () => {
  await publish(...['a', 'b', 'c'].map((id) => ({ type: 'products', id, title: id, slug: id })));
  assert.deepEqual(titles(await website.many('products')), ['a', 'b', 'c']);
  await withoutRules(async (db) => {
    const batch = writeBatch(db);
    batch.set(doc(db, 'orders', 'products'), { section: sectionOf('products', config.types.products), ids: ['c', 'a'] });
    await batch.commit();
  });
  assert.deepEqual(titles(await website.many('products')).slice(0, 2), ['c', 'a']);
  assert.deepEqual(titles(await website.many('products', { limit: 1 })), ['c']);
});

test('pages for members stay out, whatever the address', async () => {
  await publish({ type: 'club', id: 'secret', title: 'Geheime route', slug: 'geheim' });
  assert.equal(await website.at('/club/geheim'), null);
  assert.deepEqual(await website.many('club'), []);
  assert.deepEqual(await website.addresses(), []);
});
