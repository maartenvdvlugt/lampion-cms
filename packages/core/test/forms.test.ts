import assert from 'node:assert/strict';
import { test } from 'node:test';
import bikeShop from '../../../examples/bike-shop/lampion.config.ts';
import { defineConfig, field, formIn, groupsOf, inputsOf, messageId, newMessage, readMessage, type Form } from '../src/index.ts';
import { isEmail, isPhone, EMAIL_PATTERN, PHONE_PATTERN } from '../src/contact.ts';
import { MAX_STORED } from '../src/forms.ts';

const site = { name: 'x', url: 'https://example.com', language: 'nl-NL', otherLanguages: { 'nl-BE': {}, de: {} } };
const good: Form = {
  label: 'Vraag',
  fields: { name: field.text({ label: 'Naam', hint: 'Voornaam' }), size: field.choice({ label: 'Maat', options: { s: 'Klein' } }) },
  button: 'Stuur',
  sent: 'Bedankt',
  failed: 'Bel ons',
  translations: {
    de: { button: 'Senden', sent: 'Danke', failed: 'Anrufen', fields: { name: { label: 'Name', hint: 'Vorname' }, size: { label: 'Größe', options: { s: 'Klein' } } } },
  },
};
const withForm = (form: unknown, name = 'ask') => defineConfig({ site, types: {}, forms: { [name]: form as Form } });
const typed = (values: Record<string, string>) => (name: string) => values[name] ?? null;

test('form: every language has its own texts, and a region uses those of its language', () => {
  const config = withForm(good);
  assert.equal(formIn(config, 'ask').button, 'Stuur');
  assert.equal(formIn(config, 'ask', 'nl-BE').button, 'Stuur');
  const german = formIn(config, 'ask', 'de');
  assert.deepEqual(inputsOf(german).map(({ label, hint }) => [label, hint]), [['Name', 'Vorname'], ['Größe', null]]);
  assert.equal(formIn(config, 'ask', 'fr').language, 'nl-NL');
  for (const name of ['nope', '__proto__', 'toString']) assert.throws(() => formIn(config, name), /no form/);
  // Nothing of the config that visitors shouldn't see, such as the name in the admin.
  assert.ok(!JSON.stringify(german).includes('Vraag'));
});

test('form: headings make groups, and an example never takes the place of a label', () => {
  const more = { ...good, headings: { size: 'Je fiets' }, examples: { name: 'Anna' } };
  const de = { ...good.translations!.de!, headings: { size: 'Dein Rad' }, examples: { name: 'Jana' } };
  const config = withForm({ ...more, translations: { de } });
  const groups = groupsOf(formIn(config, 'ask', 'de'));
  assert.deepEqual(groups.map(({ heading, inputs }) => [heading, inputs.map(({ name, label, example }) => [name, label, example])]), [
    [null, [['name', 'Name', 'Jana']]],
    ['Dein Rad', [['size', 'Größe', null]]],
  ]);
  assert.deepEqual(groupsOf(formIn(withForm(good), 'ask')).map(({ heading, inputs }) => [heading, inputs.length]), [[null, 2]]);
  const ask = (form: unknown) => () => withForm(form);
  assert.throws(ask(more), /de\.headings\.size is missing/);
  assert.throws(ask({ ...good, headings: { nope: 'x' } }), /headings\.nope isn't a field/);
  assert.throws(ask({ ...good, examples: { size: 'x' } }), /examples\.size: a choice field can't show an example/);
  assert.throws(ask({ ...good, translations: { de } }), /de\.examples\.name isn't in the main language/);
});

test('form: mistakes in the config are explained', () => {
  const de = good.translations!.de!;
  for (const [form, words, name] of [
    [good, 'forms.Ask:', 'Ask'],
    [{ ...good, fields: {} }, 'needs 1 to 30 fields'],
    [{ ...good, fields: { ...good.fields, photo: field.image({ label: 'x' }) } }, 'photo is a image field'],
    [{ ...good, fields: { 'a.b': field.text({ label: 'x' }) } }, 'forms.ask.fields.a.b'],
    [{ ...good, fields: { ...good.fields, long: field.longText({ label: 'x', maxLength: 9000 }) } }, 'characters'],
    [{ ...good, failed: ' ' }, 'forms.ask.failed is empty'],
    [{ ...good, translations: {} }, 'translations needs "de"'],
    [{ ...good, translations: { ...good.translations, fr: de } }, 'translations has "fr"'],
    [{ ...good, translations: { de: { ...de, sent: '' } } }, 'de.sent is empty'],
    [{ ...good, translations: { de: { ...de, fields: { ...de.fields, nope: { label: 'x' } } } } }, 'nope isn\'t a field'],
    [{ ...good, translations: { de: { ...de, fields: { size: { label: 'x' } } } } }, 'de.fields.name is missing'],
    [{ ...good, translations: { de: { ...de, fields: { ...de.fields, name: { label: 'x' } } } } }, 'name.hint is missing'],
    [{ ...good, translations: { de: { ...de, fields: { ...de.fields, size: { label: 'x' } } } } }, 'options.s is missing'],
  ] as [unknown, string, string?][]) {
    assert.throws(() => withForm(form, name), (error: Error) => error.message.includes(words), words);
  }
});

test('form: the browser refuses the same email addresses and phone numbers as Lampion', () => {
  // Browsers read `pattern` like this, with the "v" that is stricter about signs.
  const matches = (pattern: string, value: string) => new RegExp(`^(?:${pattern})$`, 'v').test(value);
  for (const value of ['a@b.nl', 'a@b', 'a b@c.nl', '<a@b.nl>', 'a@b.nl,c@d.nl']) assert.equal(matches(EMAIL_PATTERN, value), isEmail(value), value);
  for (const value of ['+31 (0)20 555-0142', '020/555.0142', 'call me', '0'.repeat(40)]) assert.equal(matches(PHONE_PATTERN, value), isPhone(value), value);
});

test('message: what someone typed comes back in the admin', () => {
  const form = formIn(bikeShop, 'contact', 'nl');
  const { message, problems } = newMessage(form, typed({ name: ' Ann ', email: 'ann@x.nl', topic: 'repair', message: 'Hallo\r\n"daar"' }));
  assert.deepEqual(problems, []);
  const read = readMessage(bikeShop, message);
  assert.deepEqual([read.from, read.email, read.language, read.form], ['Ann', 'ann@x.nl', 'nl', 'contact']);
  assert.deepEqual(read.parts.map(({ label, value }) => [label, value]), [
    ['Your name', 'Ann'], ['Your email address', 'ann@x.nl'], ['What is it about?', 'repair'], ['Your message', 'Hallo\n"daar"'],
  ]);
});

test('message: every kind of field, and what is wrong with it', () => {
  const fields = {
    agree: field.yesNo({ label: 'x', required: true }),
    count: field.number({ label: 'x', min: 1 }),
    day: field.date({ label: 'x' }),
    at: field.dateTime({ label: 'x' }),
    phone: field.phone({ label: 'x' }),
    note: field.text({ label: 'x' }),
  };
  const config = defineConfig({ site: { ...site, otherLanguages: {} }, types: {}, forms: { ask: { ...good, translations: {}, fields } } });
  const form = formIn(config, 'ask');
  const codes = (values: Record<string, string>) => newMessage(form, typed(values)).problems.map(({ path, code }) => `${path}: ${code}`);
  const right = { agree: 'on', count: '2', day: '2027-01-31', at: '2027-01-31T10:00', phone: '020 555 0142', note: 'x' };
  assert.deepEqual(codes(right), []);
  assert.deepEqual(readMessage(config, newMessage(form, typed(right)).message).parts.map(({ value }) => value), [true, 2, '2027-01-31', '2027-01-31T10:00', '020 555 0142', 'x']);
  assert.deepEqual(codes({}), ['fields.agree: required']);
  assert.deepEqual(codes({ ...right, count: '0', day: '2027-02-31', phone: 'x', note: 'x'.repeat(201) }), ['fields.count: out-of-range', 'fields.day: bad-date', 'fields.phone: bad-phone', 'fields.note: too-long']);
  // "1e999" is a number in a text, but not one that can be stored.
  assert.deepEqual(codes({ ...right, count: '1e999' }), ['fields.count: wrong-kind']);
});

test('message: the longest one that a form allows always fits', () => {
  const fields = Object.fromEntries(Array.from({ length: 30 }, (_, i) => [`${'x'.repeat(37)}${i}`, field.text({ label: 'x', maxLength: 266 })]));
  const config = defineConfig({ site: { ...site, otherLanguages: {} }, types: {}, forms: { ask: { ...good, translations: {}, fields } } });
  const { message, problems } = newMessage(formIn(config, 'ask'), () => `a${'\n"'.repeat(132)}a`);
  assert.deepEqual(problems, []);
  assert.ok(message.fields.length <= MAX_STORED, String(message.fields.length));
});

test('message: nothing a stranger stores can break or mislead the admin', () => {
  for (const data of [null, undefined, 1, 'x', [], {}, { form: {}, fields: {} }, { form: '__proto__', fields: '{' }, { form: 'contact', fields: '[1]' }, { form: 'contact', fields: 'null' }]) {
    assert.deepEqual(readMessage(bikeShop, data).parts, []);
  }
  const read = (fields: object, form = 'contact') => readMessage(bikeShop, { form, language: 'en', fields: JSON.stringify(fields) });
  // Wrong kinds and made-up choices are left out.
  assert.deepEqual(read({ name: { a: 1 }, topic: 'nope', email: ['a@b.nl'], message: 5 }).parts, []);
  // No answer button for something that isn't one address.
  for (const email of ['a@b.nl?bcc=c@d.nl, e@f.nl', 'a@b.nl, c@d.nl', 'x', '']) assert.equal(read({ email }).email, null, email);
  // Text that turns around, and invisible signs.
  assert.equal(read({ name: 'gpj.\u202eexe\u0000\u200b\u061c' }).from, 'gpj.exe');
  assert.equal(read({ name: `${'a'.repeat(300)}` }).from.length, 100);
  // A field or form that the developer removed later: still there, as plain text.
  assert.deepEqual(read({ old: 'still here', nested: { a: 1 } }).parts.map(({ label, value }) => [label, value]), [['old', 'still here']]);
  assert.equal(read({ name: 'Ann' }, 'gone').parts.length, 1);
  assert.equal(read(Object.fromEntries(Array.from({ length: 500 }, (_, i) => [`x${i}`, 'x']))).parts.length, 30);
});

test('message: its place is the hour and a number', () => {
  assert.equal(messageId(new Date('2027-01-01T16:59:59Z'), 7), '499672-07');
  assert.equal(messageId(new Date('2027-01-01T17:00:00Z'), 29), '499673-29');
});
