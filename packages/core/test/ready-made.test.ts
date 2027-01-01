import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  countries, defineConfig, field, formatsOf, momentOf, newDraft, parseFields, parseItem, phoneLink, sets, structuredData,
  type Address, type Config,
} from '../src/index.ts';

const kinds = {
  email: field.email({ label: 'x' }),
  phone: field.phone({ label: 'x' }),
  address: field.address({ label: 'x' }),
  when: field.dateTime({ label: 'x' }),
};
const read = (fields: Record<string, unknown>) => {
  const { value, problems } = parseFields(kinds, fields);
  return { value, codes: problems.map(({ path, code }) => `${path}: ${code}`) };
};
const place = (more: Partial<Address> = {}): Address => ({
  street: 'Kade 12', postalCode: '3421 AA', city: 'Oudewater', region: '', country: '', ...more,
});

test('email and phone: mistakes are reported and the text is kept', () => {
  for (const phone of ['+31 (0)20 555 0142', '020-5550142', '(020) 555 0142', '112', ' 555 0142 ']) {
    assert.deepEqual(read({ phone }), { value: { email: '', phone, address: null, when: null }, codes: [] }, phone);
  }
  for (const phone of ['call us', '+', '12', '()()()', '020 555 0142 ext 3']) {
    assert.deepEqual(read({ phone }).codes, ['fields.phone: bad-phone'], phone);
    assert.equal(read({ phone }).value.phone, phone);
  }
  assert.deepEqual(read({ email: 'a@b.nl' }).codes, []);
  for (const email of ['a@b', 'a b@c.nl', '<a@b.nl>']) assert.deepEqual(read({ email }).codes, ['fields.email: bad-email']);
});

test('a phone link only has what a phone can call', () => {
  assert.equal(phoneLink('+31 (0)20 555 0142'), 'tel:+31205550142');
  assert.equal(phoneLink('0031 20 555 0142'), 'tel:+31205550142');
  assert.equal(phoneLink('(020) 555-0142'), 'tel:0205550142');
  assert.equal(phoneLink('javascript:alert(1)'), 'tel:1');
});

test('address: always complete for the website, and never half empty without a warning', () => {
  assert.deepEqual(read({ address: place() }), {
    value: { email: '', phone: '', address: place(), when: null }, codes: [],
  });
  assert.deepEqual(read({ address: { city: 'Oudewater', street: 7, extra: 1 } }).value.address, place({ street: '', postalCode: '' }));
  assert.deepEqual(read({ address: { country: 'NL' } }), read({}));
  assert.deepEqual(read({ address: place({ city: ' ' }) }).codes, ['fields.address.city: required']);
  const odd = read({ address: place({ country: 'XX' }) });
  assert.deepEqual([odd.value.address, odd.codes], [place(), ['fields.address.country: not-an-option']]);
  assert.deepEqual(read({ address: 'Kade 12' }).codes, ['fields.address: wrong-kind']);
  const required = { address: field.address({ label: 'x', required: true }) };
  assert.deepEqual(parseFields(required, { address: { country: 'NL' } }).problems, [{ path: 'fields.address', code: 'required' }]);
});

test('countries: real ones only, in the language and order of the reader', () => {
  const codes = new Set(countries('en').map(({ code }) => code));
  for (const code of ['NL', 'BE', 'GB', 'US', 'JP', 'XK']) assert.ok(codes.has(code), code);
  for (const code of ['EU', 'UN', 'ZZ', 'DD', 'SU', 'UK']) assert.ok(!codes.has(code), code);
  const dutch = countries('nl').map(({ name }) => name);
  assert.ok(dutch.indexOf('Duitsland') < dutch.indexOf('Nederland'));
});

test('date with time: only what is on a calendar and a clock', () => {
  assert.equal(read({ when: '2027-05-01T19:30' }).value.when, '2027-05-01T19:30');
  for (const when of ['2027-02-30T10:00', '2027-05-01', '2027-05-01T24:00', '2027-05-01T19:30Z', '2027-05-01T19:30:00', 5]) {
    assert.deepEqual([read({ when }).value.when, read({ when }).codes], [null, ['fields.when: bad-date']], String(when));
  }
});

test('the moment in the world follows summer and winter time', () => {
  for (const [local, zone, moment] of [
    ['2027-05-01T19:30', 'Europe/Amsterdam', '2027-05-01T17:30:00.000Z'],
    ['2027-01-01T00:00', 'America/New_York', '2027-01-01T05:00:00.000Z'],
    ['2027-06-01T12:00', 'Asia/Kolkata', '2027-06-01T06:30:00.000Z'],
    // On both sides of the hour that is skipped, and in it.
    ['2027-03-28T01:59', 'Europe/Amsterdam', '2027-03-28T00:59:00.000Z'],
    ['2027-03-28T02:30', 'Europe/Amsterdam', '2027-03-28T01:30:00.000Z'],
    ['2027-03-28T03:00', 'Europe/Amsterdam', '2027-03-28T01:00:00.000Z'],
    // The hour that comes twice: the first one.
    ['2027-10-31T02:30', 'Europe/Amsterdam', '2027-10-31T00:30:00.000Z'],
    ['2027-10-31T03:30', 'Europe/Amsterdam', '2027-10-31T02:30:00.000Z'],
  ] as const) {
    assert.equal(momentOf(local, zone).toISOString(), moment, local);
  }
});

const site = {
  name: 'Kade', url: 'https://kade.example', language: 'nl-NL', currency: 'EUR', timeZone: 'Europe/Amsterdam',
  otherLanguages: { 'en-GB': {} },
} as const;

test('addresses are written in the order of their own country', () => {
  const config = defineConfig({ site, types: {} });
  const write = (address: Partial<Address>, language = 'nl-NL') => formatsOf(config, language).address(place(address));
  assert.deepEqual(write({}), ['Kade 12', '3421 AA Oudewater']);
  assert.deepEqual(write({}, 'en-GB'), ['Kade 12', '3421 AA Oudewater', 'Netherlands']);
  assert.deepEqual(write({ street: 'Mill\n1 High St', city: 'London', postalCode: 'N1 9GU', country: 'GB' }), [
    'Mill', '1 High St', 'London', 'N1 9GU', 'Verenigd Koninkrijk',
  ]);
  assert.deepEqual(write({ street: '1 Main St', city: 'Austin', region: 'TX', postalCode: '78701', country: 'US' }), [
    '1 Main St', 'Austin, TX 78701', 'Verenigde Staten',
  ]);
  assert.deepEqual(write({ street: '1-1', city: '千代田区', region: '東京都', postalCode: '100-0001', country: 'JP' }), [
    '100-0001', '東京都 千代田区', '1-1', 'Japan',
  ]);
  assert.deepEqual(write({ street: '', postalCode: '' }), ['Oudewater']);
});

test('sets: every one is a good type, in every language, and can be changed', () => {
  for (const [language, all] of Object.entries(sets)) {
    for (const [name, set] of Object.entries(all)) {
      const config = defineConfig({ site, types: { [name]: { ...set, path: `/${language}/:slug` } } });
      const draft = newDraft<number>(config, name, { uid: 'noor', now: 1 }, { title: 'x' });
      assert.equal(parseItem(config, 'x', draft).item?.title, 'x');
      assert.ok([set.label, set.about, set.titleLabel, ...Object.values(set.fields).map(({ label }) => label)].every(Boolean));
    }
  }
  const { brand: _, ...rest } = sets.en.product.fields;
  const config = defineConfig({
    site,
    types: { bikes: { ...sets.en.product, label: 'Bikes', path: '/bikes/:slug', fields: { ...rest, size: field.number({ label: 'Size' }) } } },
  });
  const { item } = parseItem(config, 'a', newDraft(config, 'bikes', { uid: 'noor', now: 1 }, { title: 'A', fields: { size: 54 } }));
  // TypeScript still knows the fields.
  const size: number | null | undefined = item?.fields.size;
  const availability: 'inStock' | 'soldOut' | 'onOrder' | null | undefined = item?.fields.availability;
  assert.deepEqual([size, availability, item && 'brand' in item.fields], [54, null, false]);
  assert.throws(
    () => defineConfig({ site, types: { a: { ...sets.en.product, fields: { price: field.text({ label: 'x' }) } } } }),
    /types\.a\.fields\.price must be a price field, because this type describes a product/,
  );
});

const all = defineConfig({
  site,
  types: {
    blog: { ...sets.nl.blogPost, path: '/blog/:slug' },
    products: { ...sets.nl.product, path: '/producten/:slug' },
    events: { ...sets.nl.event, path: '/agenda/:slug' },
    team: sets.nl.teamMember,
    shops: sets.nl.location,
    contact: { label: 'Contact', amount: 'one', path: '/contact', describes: 'location', fields: sets.nl.location.fields },
    questions: sets.nl.faq,
  },
});
const plain: Config = all;
const tell = (type: string, title: string, fields: Record<string, unknown>, more: { audience?: string; config?: Config } = {}) => {
  const config = more.config ?? plain;
  const { item } = parseItem(config, type === 'contact' ? type : 'x', newDraft(config, type, { uid: 'noor', now: 1 }, { title, fields, audience: more.audience ?? 'public' }));
  const text = structuredData(config, item!, { addressOfUpload: (path) => `https://files.example/${path}` });
  return text === null ? null : (JSON.parse(text) as Record<string, unknown>);
};
const context = { '@context': 'https://schema.org' };

test('structured data: a product with its price', () => {
  const photo = { source: 'address', address: '/photos/a.jpg', alt: '', decorative: false };
  assert.deepEqual(
    tell('products', 'Fiets', { price: { amount: 12.5, currency: 'EUR' }, availability: 'soldOut', brand: 'Kade', photo }),
    {
      ...context, '@type': 'Product', name: 'Fiets', url: 'https://kade.example/producten/fiets', image: 'https://kade.example/photos/a.jpg',
      brand: { '@type': 'Brand', name: 'Kade' },
      offers: {
        '@type': 'Offer', price: 12.5, priceCurrency: 'EUR', url: 'https://kade.example/producten/fiets', availability: 'https://schema.org/SoldOut',
      },
    },
  );
  const upload = { ...photo, source: 'upload', path: `media/public/${'a'.repeat(20)}.jpg` };
  assert.deepEqual(tell('products', 'Fiets', { photo: upload }), {
    ...context, '@type': 'Product', name: 'Fiets', url: 'https://kade.example/producten/fiets', image: `https://files.example/media/public/${'a'.repeat(20)}.jpg`,
  });
});

test('structured data: an event with its place, in the time zone of the website', () => {
  const event = {
    start: '2027-05-01T19:30', end: '2027-05-01T22:00', place: 'De Kade', address: place(), status: 'cancelled',
    price: { amount: 0, currency: 'EUR' }, tickets: { label: 'x', href: 'https://tickets.example' },
  };
  assert.deepEqual(tell('events', 'Concert', event), {
    ...context, '@type': 'Event', name: 'Concert', url: 'https://kade.example/agenda/concert',
    startDate: '2027-05-01T19:30:00+02:00', endDate: '2027-05-01T22:00:00+02:00', eventStatus: 'https://schema.org/EventCancelled',
    location: {
      '@type': 'Place', name: 'De Kade',
      address: { '@type': 'PostalAddress', streetAddress: 'Kade 12', postalCode: '3421 AA', addressLocality: 'Oudewater', addressCountry: 'NL' },
    },
    offers: { '@type': 'Offer', price: 0, priceCurrency: 'EUR', url: 'https://tickets.example' },
  });
  // An end before the start is a mistake, so it isn't told.
  assert.ok(!('endDate' in tell('events', 'Concert', { ...event, end: '2027-04-01T22:00' })!));
  assert.equal(tell('events', 'Concert', {}), null);
  const { timeZone: _, ...noZone } = site;
  assert.equal(tell('events', 'Concert', event, { config: { ...plain, site: noZone } })?.startDate, '2027-05-01T19:30');
});

test('structured data: a shop with its opening hours', () => {
  const week = (from: string, to: string) => [{ from, to }];
  const shop = { address: place(), phone: '+31 20 555 0142', hours: { monday: week('09:00', '17:00'), tuesday: week('09:00', '17:00'), saturday: week('18:00', '03:00') } };
  const data = tell('shops', 'Winkel', shop);
  assert.equal(data?.telephone, '+31 20 555 0142');
  assert.deepEqual(data?.openingHoursSpecification, [
    { '@type': 'OpeningHoursSpecification', dayOfWeek: ['Monday', 'Tuesday'], opens: '09:00', closes: '17:00' },
    { '@type': 'OpeningHoursSpecification', dayOfWeek: ['Wednesday', 'Thursday', 'Friday', 'Sunday'], opens: '00:00', closes: '00:00' },
    { '@type': 'OpeningHoursSpecification', dayOfWeek: ['Saturday'], opens: '18:00', closes: '03:00' },
  ]);
  assert.ok(!('openingHoursSpecification' in tell('shops', 'Winkel', { address: place() })!));
  // A contact page is about the business, not about something called "Contact".
  assert.equal(tell('contact', 'Contact', shop)?.name, 'Kade');
});

test('structured data: posts and people', () => {
  assert.deepEqual(tell('blog', 'Nieuw', { date: '2027-01-31', author: 'Noor' }), {
    ...context, '@type': 'BlogPosting', headline: 'Nieuw', url: 'https://kade.example/blog/nieuw', inLanguage: 'nl-NL',
    datePublished: '2027-01-31', author: { '@type': 'Person', name: 'Noor' },
  });
  assert.deepEqual(tell('team', 'Noor', { role: 'Eigenaar' }), {
    ...context, '@type': 'Person', name: 'Noor', jobTitle: 'Eigenaar', worksFor: { '@type': 'Organization', name: 'Kade', url: 'https://kade.example' },
  });
});

test('structured data: nothing for members, nothing without a description of the type, and no way out of the script', () => {
  assert.equal(tell('products', 'Fiets', {}, { audience: 'members' }), null);
  assert.equal(tell('questions', 'Waarom?', {}), null);
  const { item } = parseItem(plain, 'x', newDraft(plain, 'products', { uid: 'noor', now: 1 }, { title: '</script><script>alert(1)</script>' }));
  const text = structuredData(plain, item!)!;
  assert.ok(!text.includes('<'));
  assert.equal((JSON.parse(text) as { name: string }).name, '</script><script>alert(1)</script>');
});
