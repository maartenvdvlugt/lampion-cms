import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { test } from 'node:test';
import bikeShop from '../../../examples/bike-shop/lampion.config.ts';
import {
  can,
  defineConfig,
  field,
  changedDraft,
  inOrder,
  isSlug,
  isUpToDate,
  newDraft,
  parseBlocks,
  parseFields,
  parseItem,
  safeOrigin,
  publication,
  restoredDraft,
  safeImageAddress,
  safeLink,
  slugFrom,
  uploadAddress,
  type OpeningHours,
} from '../src/index.ts';

const codes = (problems: { path: string; code: string }[]) =>
  problems.map((problem) => `${problem.path}: ${problem.code}`);
const by = { uid: 'noor', now: 1 };

test('links: only ordinary links are allowed', () => {
  for (const link of [
    'https://example.com/a?b=c#d',
    'http://example.com',
    'mailto:hello@example.com',
    'tel:+31555',
    '/contact',
    '#prices',
  ]) {
    assert.equal(safeLink(link), link);
  }
  for (const link of [
    'javascript:alert(1)',
    'JaVaScRiPt:alert(1)',
    ' javascript:alert(1)',
    'java\nscript:alert(1)',
    'java\tscript:alert(1)',
    '\u0001javascript:alert(1)',
    'java\u200bscript:alert(1)',
    'data:text/html,<script>alert(1)</script>',
    'vbscript:x',
    'blob:https://example.com/1',
    'file:///etc/passwd',
    '//evil.example',
    '/\\evil.example',
    '/\t/evil.example',
    'https://bank.example@evil.example',
    'example.com',
    '',
    null,
    42,
    { toString: () => 'https://example.com' },
  ]) {
    assert.equal(safeLink(link), null, String(link));
  }
});

test('photos: only from the website itself or over https', () => {
  assert.equal(safeImageAddress('/photos/shop.jpg'), '/photos/shop.jpg');
  assert.equal(safeImageAddress('https://example.com/a.jpg'), 'https://example.com/a.jpg');
  for (const address of ['http://example.com/a.jpg', 'mailto:a@b.nl', '#a', 'data:image/svg+xml,x']) {
    assert.equal(safeImageAddress(address), null, address);
  }
});

test('rich text: good content stays exactly the same', () => {
  const blocks = [
    {
      id: 'a',
      type: 'text',
      parts: [
        { type: 'heading', level: 2, text: [{ text: 'Sunday' }] },
        { type: 'paragraph', text: [{ text: 'Meet ' }, { text: 'here', bold: true, link: '/contact' }] },
        { type: 'list', style: 'number', items: [{ text: [{ text: 'One', italic: true }] }] },
      ],
    },
    {
      id: 'b',
      type: 'image',
      image: { source: 'address', address: '/a.jpg', alt: 'A bike', decorative: false, width: 800, height: 450 },
      caption: '',
    },
    { id: 'c', type: 'quote', text: 'Great', source: 'Ann' },
    { id: 'd', type: 'button', label: 'Call', link: 'tel:555' },
  ];
  assert.deepEqual(parseBlocks(blocks), { value: blocks, problems: [] });
});

test('rich text: bad content is dropped and the rest stays', () => {
  const { value, problems } = parseBlocks([
    { id: 'w', type: 'html', html: '<script>' },
    'text',
    null,
    { id: 'x', type: 'text', parts: [{ type: 'paragraph', text: [{ text: 'Hi', link: 'javascript:1', style: 'x' }] }, 7] },
    { id: 'x', type: 'text', parts: 'no' },
    { id: 'y', type: 'button', label: 'Go', link: 'javascript:1' },
    { id: 'z', type: 'image', image: { source: 'address', address: 'javascript:1' } },
  ]);
  assert.deepEqual(value, [
    { id: 'x', type: 'text', parts: [{ type: 'paragraph', text: [{ text: 'Hi' }] }] },
    { id: 'x-2', type: 'text', parts: [] },
    { id: 'y', type: 'button', label: 'Go', link: null },
    { id: 'z', type: 'image', image: null, caption: '' },
  ]);
  assert.deepEqual(codes(problems), [
    '0.type: wrong-kind',
    '1: wrong-kind',
    '2: wrong-kind',
    '3.parts.0.text.0.link: bad-link',
    '3.parts.1: wrong-kind',
    '4.parts: wrong-kind',
    '5.link: bad-link',
    '6.image: bad-image',
  ]);
});

test('rich text: what someone added and didn’t finish stays, but is a problem', () => {
  const unfinished = [
    { id: 'a', type: 'quote', text: '', source: '' },
    { id: 'b', type: 'button', label: '', link: null },
  ];
  const { value, problems } = parseBlocks(unfinished);
  assert.deepEqual(value, unfinished);
  assert.deepEqual(codes(problems), ['0.text: required', '1.label: required', '1.link: bad-link']);
});

const everyKind = {
  text: field.text({ label: 'x', maxLength: 5 }),
  email: field.email({ label: 'x' }),
  phone: field.phone({ label: 'x' }),
  longText: field.longText({ label: 'x' }),
  richText: field.richText({ label: 'x' }),
  image: field.image({ label: 'x' }),
  file: field.file({ label: 'x' }),
  number: field.number({ label: 'x', min: 1, max: 9 }),
  price: field.price({ label: 'x', max: 99 }),
  yesNo: field.yesNo({ label: 'x' }),
  date: field.date({ label: 'x' }),
  choice: field.choice({ label: 'x', options: { a: 'A', b: 'B' } }),
  link: field.link({ label: 'x' }),
  hours: field.openingHours({ label: 'x' }),
  list: field.list({ label: 'x', itemLabel: 'x', fields: { name: field.text({ label: 'x' }) } }),
};
const noHours: OpeningHours = {
  monday: [], tuesday: [], wednesday: [], thursday: [], friday: [], saturday: [], sunday: [],
};
const empty = {
  text: '', email: '', phone: '', longText: '', richText: [], image: null, file: null, number: null,
  price: null, yesNo: false, date: null, choice: null, link: null, hours: noHours, list: [],
};

test('fields: whatever is stored, the website gets values of the right kind', () => {
  assert.deepEqual(parseFields(everyKind, {}), { value: empty, problems: [] });
  const names = Object.keys(everyKind);
  for (const junk of [7, 'junk', [], [null], {}, { a: { b: 1 } }, NaN, true]) {
    const { value } = parseFields(everyKind, Object.fromEntries(names.map((name) => [name, junk])));
    assert.deepEqual(Object.keys(value), names);
    assert.equal(typeof value.text, 'string');
    assert.equal(typeof value.yesNo, 'boolean');
    assert.ok(Array.isArray(value.richText) && Array.isArray(value.list));
    assert.ok(value.number === null || Number.isFinite(value.number));
    assert.ok(Object.values(value.hours).every(Array.isArray));
    assert.ok([value.image, value.file, value.date, value.choice, value.link].every((part) => part === null));
  }
  for (const junk of [null, 'x', [], 3]) assert.deepEqual(parseFields(everyKind, junk).value, empty);
});

test('fields: stored names can not reach into JavaScript itself', () => {
  const stored = JSON.parse('{"__proto__": {"text": "x"}, "choice": "constructor", "extra": 1}');
  const { value } = parseFields(everyKind, stored);
  assert.deepEqual(value, empty);
  assert.equal(({} as { text?: string }).text, undefined);
});

test('fields: no stored value can stop or freeze a website', () => {
  const inner = { name: field.text({ label: 'x' }) };
  const every = {
    text: field.text({ label: 'x' }), longText: field.longText({ label: 'x' }), richText: field.richText({ label: 'x' }),
    image: field.image({ label: 'x' }), file: field.file({ label: 'x' }), number: field.number({ label: 'x' }),
    price: field.price({ label: 'x' }), yesNo: field.yesNo({ label: 'x' }), date: field.date({ label: 'x' }),
    dateTime: field.dateTime({ label: 'x' }), email: field.email({ label: 'x' }), phone: field.phone({ label: 'x' }),
    address: field.address({ label: 'x' }), choice: field.choice({ label: 'x', options: { a: 'A' } }), link: field.link({ label: 'x' }),
    openingHours: field.openingHours({ label: 'x' }), list: field.list({ label: 'x', itemLabel: 'x', fields: inner }),
  };
  // JavaScript can't make a text of this one, and stops when you try.
  const noText = { toString: 1, valueOf: 1 };
  const names = ['source', 'address', 'path', 'amount', 'currency', 'href', 'label', 'city', 'country', 'street', 'monday', 'id', 'type', 'parts'];
  const filled = (value: unknown) => Object.fromEntries(names.map((name) => [name, value]));
  const many = (value: unknown) => Array<unknown>(150_000).fill(value);
  const strange: unknown[] = [
    noText, [noText], filled(noText), [filled(noText)],
    { ...filled(noText), source: 'address' }, { ...filled(noText), source: 'upload' }, { ...filled(noText), amount: 1 },
    many(null), [{ type: 'text', parts: many(null) }], { monday: many(null) },
    many({ id: 'same', type: 'quote', text: 'x' }),
    `a@${'.'.repeat(200_000)} `, `${'+1'.repeat(200_000)}`,
  ];
  const start = performance.now();
  for (const value of strange) {
    for (const [name, definition] of Object.entries(every)) parseFields({ [name]: definition }, { [name]: value });
  }
  // Takes less than a second. Without limits it takes minutes, or stops with an error.
  assert.ok(performance.now() - start < 20_000);
});

test('fields: mistakes an editor can make are reported, and their text is kept', () => {
  const { value, problems } = parseFields(everyKind, {
    text: 'too long',
    email: 'noor at example.com',
    phone: 'call us',
    number: 12,
    price: { amount: 100, currency: 'EUR' },
    date: '2027-02-30',
    choice: 'c',
    link: { label: 'Map', href: 'javascript:1' },
    hours: { monday: [{ from: '17:00', to: '09:00' }], tuesday: [{ from: '9:00', to: '25:00' }] },
  });
  assert.deepEqual(codes(problems), [
    'fields.text: too-long',
    'fields.email: bad-email',
    'fields.phone: bad-phone',
    'fields.number: out-of-range',
    'fields.price: out-of-range',
    'fields.date: bad-date',
    'fields.choice: not-an-option',
    'fields.link.href: bad-link',
    'fields.hours.monday.0: closes-before-opening',
    'fields.hours.tuesday.0: bad-time',
  ]);
  assert.equal(value.text, 'too long');
  assert.equal(value.email, 'noor at example.com');
});

test('fields: a price needs an amount and a currency', () => {
  const price = (raw: unknown) => parseFields({ price: everyKind.price }, { price: raw });
  assert.deepEqual(price({ amount: 12.5, currency: 'EUR', extra: 1 }), { value: { price: { amount: 12.5, currency: 'EUR' } }, problems: [] });
  for (const raw of [12, '12', { amount: '12', currency: 'EUR' }, { amount: NaN, currency: 'EUR' }, { amount: 1 }, { amount: 1, currency: '€' }]) {
    const { value, problems } = price(raw);
    assert.deepEqual([value.price, codes(problems)], [null, ['fields.price: wrong-kind']]);
  }
  assert.deepEqual(codes(price({ amount: -1, currency: 'EUR' }).problems), ['fields.price: out-of-range']);
});

test('fields: opening hours can go past midnight', () => {
  const problemsFor = (from: string, to: string) =>
    codes(parseFields(everyKind, { hours: { friday: [{ from, to }] } }).problems);
  for (const [from, to] of [['17:00', '01:00'], ['17:00', '00:00'], ['22:00', '06:00']] as const) {
    assert.deepEqual(problemsFor(from, to), []);
  }
  for (const [from, to] of [['22:00', '06:01'], ['05:00', '05:00'], ['17:00', '09:00']] as const) {
    assert.deepEqual(problemsFor(from, to), ['fields.hours.friday.0: closes-before-opening']);
  }
});

test('fields: empty required fields are reported for every kind', () => {
  const required = Object.fromEntries(
    Object.entries(everyKind).map(([name, definition]) => [name, { ...definition, required: true }]),
  );
  const { problems } = parseFields(required, { text: '  ', richText: [{ id: 'a', type: 'text', parts: [] }] });
  // A yes or no question always has an answer.
  const expected = Object.keys(everyKind).filter((name) => name !== 'yesNo');
  assert.deepEqual(codes(problems), expected.map((name) => `fields.${name}: required`));
});

test('config: drafts never go over an address without https', async () => {
  const types = { contact: { label: 'Contact', amount: 'one' as const, path: '/contact', fields: { text: field.longText({ label: 'Text' }) } } };
  const at = (url: string) => defineConfig({ site: { name: 'X', url, language: 'en' }, types });
  assert.ok(at('http://localhost:3000') && at('https://shop.example'));
  for (const url of ['http://shop.example', 'http://localhost.shop.example', 'http://192.168.1.5']) assert.throws(() => at(url), /https:\/\//, url);
  assert.equal(safeOrigin('http://127.0.0.1:5174/#/x'), 'http://127.0.0.1:5174');
  for (const admin of ['http://shop.web.app', 'http://localhost@shop.example', 'ftp://localhost']) assert.throws(() => safeOrigin(admin), /https:\/\//, admin);
});

test('config: mistakes are explained together', () => {
  const site = { name: 'x', url: 'https://example.com', language: 'en' };
  assert.throws(
    () =>
      defineConfig({
        site: { ...site, url: 'example.com' },
        photos: [{ address: 'javascript:alert(1)', alt: 'x' }, { address: '/photos/shop.jpg', alt: ' ' }],
        types: {
          'News-post': { label: 'x', amount: 'many', path: '/news', section: 'a:b', fields: {} },
          contact: { label: 'x', amount: 'one', path: '/c/:slug', fields: { 'a.b': everyKind.text } },
          a: { label: 'x', amount: 'one', path: '/a', order: 'title', fields: {} },
          c: { label: 'x', amount: 'many', order: { field: 'nope', first: 'highest' }, fields: {} },
          b: {
            label: 'x',
            amount: 'one',
            path: '/a',
            fields: { rows: field.list({ label: 'x', itemLabel: 'x', fields: { id: everyKind.text } }) },
          },
        },
      }),
    (error: Error) => {
      for (const part of ['site.url', 'photos.0.address', 'photos.1.alt', 'types.News-post:', 'News-post.section', 'News-post.path', 'contact.path', 'a.b', 'same as the path of "a"', '"id" is used', 'a.order only', 'order uses "nope"']) {
        assert.ok(error.message.includes(part), part);
      }
      return true;
    },
  );
});

test('slugs: readable addresses from any title', () => {
  assert.equal(slugFrom('Où est le café?'), 'ou-est-le-cafe');
  assert.equal(slugFrom('  Noor’s bike & Straße  '), 'noors-bike-strasse');
  assert.equal(slugFrom('Öffnungszeiten über Ostern', 'de-AT'), 'oeffnungszeiten-ueber-ostern');
  // Accents only go away on Latin letters. Elsewhere they are part of the word.
  assert.equal(slugFrom('自転車の修理!'), '自転車の修理');
  assert.equal(slugFrom('Новый велосипед'), 'новый-велосипед');
  assert.equal(slugFrom('साइकिल की मरम्मत'), 'साइकिल-की-मरम्मत');
  for (const title of ['Où est', 'Новый велосипед', 'साइकिल की मरम्मत', 'دراجة جديدة', 'ガイド']) assert.ok(isSlug(slugFrom(title)), title);
  assert.equal(slugFrom('!?'), '');
  for (const bad of ['a/b', 'a b', 'A', 'a--b', '..', 'a.b', 'a\u202eb', '']) assert.equal(isSlug(bad), false, bad);
  assert.ok(slugFrom('a '.repeat(200)).length <= 100);
  assert.ok(!slugFrom('a '.repeat(200)).endsWith('-'));
});

const ids = { item: 'a', version: 'v' };

test('publishing: the website never says who wrote it, the history does', () => {
  const draft = newDraft(bikeShop, 'home', by, { fields: { heading: 'Hi' } });
  const { published, version } = publication(draft, null, ids, by);
  assert.ok(!JSON.stringify(published).includes('noor'));
  assert.equal(version.publishedBy, 'noor');
});

test('publishing: old addresses keep working, also after putting an old version back', () => {
  const draft = newDraft(bikeShop, 'news', by, { title: 'First' });
  const first = publication(draft, null, ids, { uid: 'noor', now: 10 });
  const renamed = changedDraft(bikeShop, draft, { slug: 'second' }, by);
  const second = publication(renamed, first.published, ids, { uid: 'noor', now: 20 });
  assert.deepEqual([second.published.slug, second.published.slugs], ['second', ['second', 'first']]);
  assert.deepEqual([second.published.firstPublishedAt, second.published.publishedAt], [10, 20]);

  const restored = restoredDraft(bikeShop, renamed, first.version, by);
  assert.deepEqual([restored.slug, restored.revision, restored.createdAt], ['first', 3, 1]);
  // Also when it was off the website in between, and only the history remains.
  const back = publication(restored, second.version, ids, by).published;
  assert.deepEqual([back.slug, back.slugs], ['first', ['first', 'second']]);

  assert.equal(isUpToDate(draft, first.published), true);
  assert.equal(isUpToDate(renamed, first.published), false);
  assert.equal(isUpToDate(draft, null), false);
});

test('lists: what they are sorted by follows the content', () => {
  const news = newDraft(bikeShop, 'news', by, { title: 'x', fields: { date: '2027-01-09' } });
  assert.equal(news.sort, '2027-01-09');
  assert.equal(changedDraft(bikeShop, news, { fields: { date: '2027-02-01' } }, by).sort, '2027-02-01');
  assert.equal(newDraft(bikeShop, 'clubRides', by, { title: ' Around Town ' }).sort, 'around town');
  assert.equal(newDraft(bikeShop, 'bikes', by, { title: 'x' }).sort, null);
  assert.equal(newDraft(bikeShop, 'home', by).sort, null);
});

test('lists: an order by hand, with new items last', () => {
  const items = ['new', 'a', 'b', 'newer'].map((id) => ({ id }));
  const order = (stored: unknown) => inOrder(bikeShop, 'bikes', items, stored).map((item) => item.id).join();
  assert.equal(order({ section: 'bikes', ids: ['b', 'gone', 'a'] }), 'b,a,new,newer');
  for (const bad of [undefined, null, 7, { section: 'news', ids: ['b'] }, { section: 'bikes', ids: 'b' }]) {
    assert.equal(order(bad), 'new,a,b,newer');
  }
});

test('media: a draft knows which uploaded files it uses, also inside rich text', () => {
  const file = (letter: string, kind = 'jpg') => `media/public/${letter.repeat(20)}.${kind}`;
  const image = (letter: string) => ({ source: 'upload', path: file(letter) });
  const fields = {
    photo: image('b'),
    leaflet: { source: 'upload', path: file('c', 'pdf') },
    text: [{ type: 'image', image: image('a') }, { type: 'image', image: image('b') }],
    bad: { source: 'upload', path: '../x' },
  };
  assert.deepEqual(newDraft(bikeShop, 'bikes', by, { fields }).files, [file('a'), file('b'), file('c', 'pdf')]);

  const { value, problems } = parseFields(
    { photo: everyKind.image, leaflet: everyKind.file, page: everyKind.file, mail: everyKind.file },
    { photo: fields.leaflet, leaflet: fields.leaflet, page: { source: 'address', address: '/menu.pdf', label: 'Menu' }, mail: { source: 'address', address: 'mailto:a@b.nl' } },
  );
  assert.deepEqual(value.leaflet, { ...fields.leaflet, label: '' });
  assert.deepEqual(value.page, { source: 'address', address: '/menu.pdf', label: 'Menu' });
  assert.deepEqual(codes(problems), ['fields.photo: bad-image', 'fields.mail: bad-file']);
});

test('media: the address of an uploaded file', () => {
  assert.equal(
    uploadAddress('shop.firebasestorage.app', 'media/public/a b.jpg'),
    'https://firebasestorage.googleapis.com/v0/b/shop.firebasestorage.app/o/media%2Fpublic%2Fa%20b.jpg?alt=media',
  );
});

test('items: the example website can be read, with the right types', () => {
  const draft = newDraft(bikeShop, 'news', by, {
    title: 'Winter ride',
    fields: { date: '2027-01-09', topic: 'rides', text: [{ id: 'a', type: 'quote', text: 'Brr', source: '' }] },
  });
  const { item, problems } = parseItem(bikeShop, 'abc', draft);
  assert.deepEqual(problems, []);
  assert.ok(item?.type === 'news');
  assert.equal(item.path, '/news/winter-ride');
  // These two lines only compile when TypeScript knows the fields of a news post.
  const topic: 'workshop' | 'rides' | null = item.fields.topic;
  const date: string | null = item.fields.date;
  assert.deepEqual([topic, date], ['rides', '2027-01-09']);

  const ride = newDraft(bikeShop, 'clubRides', by);
  assert.deepEqual([ride.section, ride.audience], ['club', 'members']);
});

test('items: an item that pretends to be another page is refused', () => {
  const contact = newDraft(bikeShop, 'contact', by);
  const reason = (id: string, raw: unknown) => {
    const { item, problems } = parseItem(bikeShop, id, raw);
    assert.equal(item, null);
    return codes(problems).join();
  };
  assert.ok(parseItem(bikeShop, 'contact', contact).item);
  assert.equal(reason('contact2', contact), 'id: wrong-id');
  // An item of a list in the place of a page.
  assert.equal(reason('contact', newDraft(bikeShop, 'news', by, { title: 'Hi' })), 'id: wrong-id');
  assert.equal(changedDraft(bikeShop, { ...contact, section: 'news' }, {}, by).section, 'pages');
  assert.equal(reason('contact', { ...contact, section: 'news' }), 'section: wrong-section');
  assert.equal(reason('contact', { ...contact, type: 'constructor' }), 'type: unknown-type');
  assert.equal(reason('contact', { ...contact, audience: 1 }), 'audience: wrong-kind');
  assert.equal(reason('a', { ...newDraft(bikeShop, 'news', by), slug: '../contact' }), 'slug: bad-slug');
  assert.equal(reason('a', null), ': wrong-kind');
});

test('items: a photo that readers may not see is reported', () => {
  const photo = (audience: string) => ({ source: 'upload', path: `media/${audience}/${'a'.repeat(20)}.jpg`, alt: '' });
  const problems = (audience: string, photoFor: string) => {
    const draft = newDraft(bikeShop, 'home', by, { audience, fields: { heading: 'Hi', photo: photo(photoFor) } });
    return codes(parseItem(bikeShop, 'home', draft).problems);
  };
  assert.deepEqual(problems('public', 'members'), ['fields.photo: file-not-visible']);
  assert.deepEqual(problems('members', 'members'), []);
  assert.deepEqual(problems('members', 'public'), []);
});

test('rights: a right can be limited to one type, but only for content', () => {
  assert.ok(can(['content.edit'], 'content.edit', 'news'));
  assert.ok(can(['content.edit:news'], 'content.edit', 'news'));
  assert.ok(!can(['content.edit:news'], 'content.edit', 'home'));
  assert.ok(!can(['content.edit:news'], 'content.edit'));
  assert.ok(!can(['content.edit:news'], 'content.publish', 'news'));
});

test('structure: core has no dependencies and only imports its own files', () => {
  const core = new URL('../', import.meta.url);
  const manifest = JSON.parse(readFileSync(new URL('package.json', core), 'utf8'));
  for (const kind of ['dependencies', 'peerDependencies', 'optionalDependencies']) {
    assert.equal(manifest[kind], undefined);
  }
  for (const file of readdirSync(new URL('src/', core))) {
    const source = readFileSync(new URL(`src/${file}`, core), 'utf8');
    for (const [, from] of source.matchAll(/(?:from|import)\s*\(?\s*'([^']+)'/g)) {
      assert.match(from ?? '', /^\.\//, `${file} imports ${from}`);
    }
  }
});

test('config: pages for members need a place to log in, with an address of its own', () => {
  const site = { name: 'x', url: 'https://example.com', language: 'en', otherLanguages: { de: {} } };
  const page = { label: 'x', amount: 'one', fields: {} } as const;
  const club = { ...page, path: '/club', audience: 'members' } as const;
  assert.throws(() => defineConfig({ site, types: { club } }), /types\.club\.audience is "members".*visitors: \{ account/);
  for (const account of ['/', 'account', '/Account', '/a/:slug', '//x.example', '/account?a=b']) {
    assert.throws(() => defineConfig({ site, visitors: { account }, types: { club } }), /visitors\.account is/, account);
  }
  for (const paths of [{ path: '/account' }, { path: '/x', paths: { de: '/account' } }]) {
    assert.throws(() => defineConfig({ site, visitors: { account: '/account' }, types: { page: { ...page, ...paths } } }), /types\.page\.path is the same as visitors\.account/);
  }
  assert.ok(defineConfig({ site, visitors: { account: '/account' }, types: { club } }));
});
