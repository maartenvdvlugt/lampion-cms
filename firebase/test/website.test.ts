/** What a website can read without a login, in one language and in more. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { doc, serverTimestamp, updateDoc, writeBatch } from 'firebase/firestore';
import { defineConfig, field, newDraft, publication, sectionOf, withTranslation, type Changes, type Config } from '../../packages/core/src/index.ts';
import { createWebsite } from '../../packages/website/src/index.ts';
import { clearPhotos, setUp, storageWithoutRules, withoutRules } from './helpers.ts';

setUp();

const config = defineConfig({
  site: { name: 'Fietsen', url: 'https://fietsen.example', language: 'nl', otherLanguages: { de: {}, ar: {} } },
  visitors: { account: '/account' },
  types: {
    start: { label: 'Home', amount: 'one', path: '/', fields: {} },
    visit: { label: 'Contact', amount: 'one', path: '/contact', paths: { de: '/kontakt' }, fields: { hours: field.openingHours({ label: 'Open' }) } },
    blog: {
      label: 'Nieuws', amount: 'many', path: '/nieuws/:slug', paths: { de: '/neues/:slug' }, order: { field: 'date', first: 'highest' },
      fields: { date: field.date({ label: 'Datum' }), text: field.longText({ label: 'Tekst' }), related: field.related({ label: 'Lees ook', to: ['blog', 'visit', 'club'] }) },
    },
    products: { label: 'Fietsen', amount: 'many', path: '/fietsen/:slug', order: 'by hand', fields: {} },
    club: { label: 'Club', amount: 'many', path: '/club/:slug', audience: 'members', fields: {} },
  },
});
const website = createWebsite(config, {
  firebase: { projectId: 'demo-lampion', storageBucket: 'demo-lampion' },
  local: { host: '127.0.0.1', firestorePort: 8080, storagePort: 9199 },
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

test('an item never gets the address of another type, now or from before', async () => {
  await publish(
    { type: 'products', id: 'bike-1', title: 'Fiets', slug: 'stadsfiets', before: { title: 'Fiets', slug: 'oude-fiets' } },
    { type: 'blog', id: 'post-1', title: 'Nieuws', slug: 'nieuws' },
  );
  // The rules don't check this list, so someone could claim any address.
  await withoutRules((db) => updateDoc(doc(db, 'published/post-1'), { slugs: ['nieuws', 'oude-fiets', 'stadsfiets', 'weg', 'de/weg'] }));
  assert.deepEqual(await website.at('/fietsen/oude-fiets'), { item: null, movedTo: '/fietsen/stadsfiets' });
  assert.equal((await website.at('/fietsen/stadsfiets'))?.item?.id, 'bike-1');
  for (const path of ['/fietsen/weg', '/de/fietsen/weg', '/club/weg']) assert.equal(await website.at(path), null, path);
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
  // Without an order, the same as the admin shows: by title. The database would give them by id.
  await publish({ type: 'products', id: 'z', title: '0', slug: 'z' });
  assert.deepEqual(titles(await website.many('products')), ['0', 'a', 'b', 'c']);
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

/** What Firebase's login gives to the browser. The test version doesn't check the signature. */
const tokenOf = (uid: string, more: object = {}) => {
  const part = (data: object) => Buffer.from(JSON.stringify(data)).toString('base64url');
  const time = Math.floor(Date.now() / 1000);
  const claims = { iss: 'https://securetoken.google.com/demo-lampion', aud: 'demo-lampion', auth_time: time, iat: time, exp: time + 3600, sub: uid, user_id: uid };
  return `${part({ alg: 'none', type: 'JWT' })}.${part({ ...claims, email: `${uid}@x.nl`, email_verified: true, ...more })}.`;
};

test('members read what is for members, and nobody else does', async () => {
  await publish(
    { type: 'club', id: 'secret', title: 'Geheime route', slug: 'nieuw', before: { title: 'Geheime route', slug: 'oud' } },
    { type: 'products', id: 'bike', title: 'Fiets', slug: 'fiets' },
  );
  const member = website.forMember(tokenOf('member'));
  assert.equal((await member.at('/club/nieuw'))?.title, 'Geheime route');
  assert.equal((await member.at('/club/oud'))?.path, '/club/nieuw');
  assert.deepEqual(titles(await member.many('club')), ['Geheime route']);
  const chosen = [{ type: 'club', id: 'secret' }, { type: 'products', id: 'bike' }] as const;
  assert.deepEqual(titles(await member.related(chosen)), ['Geheime route', 'Fiets']);
  // What everyone may see comes from `website` itself.
  assert.equal(await member.at('/fietsen/fiets'), null);

  const refused = [tokenOf('pending'), tokenOf('nobody'), 'none', '', 'a b.c.d', 'x\r\nX-Other: 1', undefined as unknown as string];
  for (const token of refused) {
    const visitor = website.forMember(token);
    assert.equal(await visitor.at('/club/nieuw'), null, token);
    assert.deepEqual(await visitor.many('club'), [], token);
    assert.ok(!titles(await visitor.related(chosen)).includes('Geheime route'), token);
  }
  // An owner switches off the access. It works at once, also with a login from before.
  await withoutRules((db) => updateDoc(doc(db, 'visitors', 'member'), { blocked: true, audiences: {} }));
  assert.equal(await member.at('/club/nieuw'), null);
  assert.deepEqual(titles(await member.related(chosen)), ['Fiets']);
});

test('files for members', async () => {
  await clearPhotos();
  const path = `media/members/${'a'.repeat(20)}.pdf`;
  const file = { source: 'upload', path, label: 'Route' } as const;
  await storageWithoutRules(async (storage) => {
    await storage.ref(path).put(new Uint8Array(10), { contentType: 'application/pdf' });
  });
  // Without an address, a website can't put one on a page where it doesn't work.
  assert.equal(website.fileAddress(file), null);
  assert.match(website.fileAddress({ ...file, path: path.replace('members', 'public') })!, /^http/);
  const found = await website.forMember(tokenOf('member')).protectedFile(path);
  assert.equal((await found?.arrayBuffer())?.byteLength, 10);
  for (const token of [tokenOf('pending'), tokenOf('nobody'), 'none']) {
    assert.equal(await website.forMember(token).protectedFile(path), null, token);
  }
  for (const wrong of ['', '../x', 'media/members/../../x', `${path}/x`, `other/${path}`, path.replace('a.pdf', 'b.pdf')]) {
    assert.equal(await website.forMember(tokenOf('member')).protectedFile(wrong), null, wrong);
  }
});

test('related: only what this visitor may see, in this language, in the order of the editor', async () => {
  const related = [
    { type: 'visit', id: 'visit' }, { type: 'club', id: 'secret' }, { type: 'blog', id: 'not-published' },
    { type: 'blog', id: 'second' }, { type: 'blog', id: 'bike' }, { type: 'blog', id: 'first' },
  ] as const;
  await publish(
    { type: 'blog', id: 'first', title: 'Eerste', slug: 'eerste', fields: { related }, languages: { de: { title: 'Erste', slug: 'erste' } } },
    { type: 'blog', id: 'second', title: 'Tweede', slug: 'tweede' },
    { type: 'visit', id: 'visit', title: 'Contact', languages: { de: { title: 'Kontakt' } } },
    { type: 'club', id: 'secret', title: 'Geheime route', slug: 'geheim' },
    // Chosen as a post, but it is a bike. Then TypeScript would be wrong about its fields.
    { type: 'products', id: 'bike', title: 'Fiets', slug: 'fiets' },
  );
  const item = (await website.at('/nieuws/eerste'))?.item;
  assert.ok(item?.type === 'blog');
  const chosen = item.fields.related;
  assert.deepEqual(chosen, related);
  assert.deepEqual(titles(await website.related(chosen)), ['Contact', 'Tweede', 'Eerste']);
  assert.deepEqual(titles(await website.related(chosen, 'de')), ['Kontakt', 'Erste']);
  assert.deepEqual(await website.related([]), []);
  // Nothing that someone stored can make another question of it.
  assert.deepEqual(await website.related([{ type: 'blog', id: '../drafts/first' }, { type: 'blog', id: 'first?x=1' }]), []);
});
