/** Fields to choose several options, and to point to other pages and items. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { defineConfig, field, formIn, MAX_RELATED, newMessage, parseFields, readMessage, typedIn, type Field, type Form } from '../src/index.ts';

const read = (one: Field, raw: unknown) => {
  const { value, problems } = parseFields({ one }, { one: raw });
  return [value.one, problems.map(({ code }) => code)];
};
const site = { name: 'x', url: 'https://example.com', language: 'en' };

test('several options: in the order of the config, without doubles or made-up ones', () => {
  const extras = field.choices({ label: 'x', options: { lights: 'Lights', lock: 'Lock' } });
  assert.deepEqual(read(extras, undefined), [[], []]);
  assert.deepEqual(read(extras, ['lock', 'lights', 'lock']), [['lights', 'lock'], []]);
  // Also when the developer takes an option away later.
  assert.deepEqual(read(extras, ['gone', '__proto__', 'toString', 7, null, 'lock']), [['lock'], []]);
  assert.deepEqual(read(extras, 'lock'), [[], ['wrong-kind']]);
  assert.deepEqual(read({ ...extras, required: true }, ['gone']), [[], ['required']]);
});

test('related: only the type and id, of the types in the config', () => {
  const related = field.related({ label: 'x', to: ['news', 'bikes'], max: 2 });
  const [a, b, c] = ['a', 'b', 'c'].map((id) => ({ type: 'news', id }));
  assert.deepEqual(read(related, undefined), [[], []]);
  assert.deepEqual(read(related, [b, a, b]), [[b, a], []]);
  const junk = [{ type: 'club', id: 'a' }, { type: 'news', id: '../drafts/a' }, { type: 'news', id: 'x'.repeat(65) }, { type: 'news' }, 'a', null, [], { type: '__proto__', id: 'a' }];
  assert.deepEqual(read(related, [...junk, { ...a, title: 'Not kept' }]), [[a], []]);
  assert.deepEqual(read(related, { 0: a }), [[], ['wrong-kind']]);
  assert.deepEqual(read(related, [a, b, c]), [[a, b, c], ['too-many']]);
  assert.deepEqual(read({ ...related, required: true }, junk), [[], ['required']]);
  // The website asks for each of them, so a broken item can't make it ask for thousands.
  const many = Array.from({ length: 5000 }, (_, i) => ({ type: 'news', id: `n${i}` }));
  assert.equal((read(related, many)[0] as unknown[]).length, MAX_RELATED);
});

test('related: mistakes in the config are explained, also inside a list', () => {
  const withField = (one: Field) => () => defineConfig({ site, types: { page: { label: 'x', amount: 'one', path: '/', fields: { one } } } });
  assert.throws(withField(field.related({ label: 'x', to: [] })), /one\.to is empty/);
  assert.throws(withField(field.related({ label: 'x', to: ['page', 'toString'] })), /one\.to has "toString"/);
  assert.throws(withField(field.related({ label: 'x', to: ['page'], max: 51 })), /one\.max/);
  assert.throws(withField(field.list({ label: 'x', itemLabel: 'x', fields: { two: field.related({ label: 'x', to: ['nope'] }) } })), /two\.to has "nope"/);
  assert.doesNotThrow(withField(field.related({ label: 'x', to: ['page'], max: 1 })));
});

test('a form with several answers: sent, stored and read', () => {
  const form: Form = { label: 'x', fields: { days: field.choices({ label: 'When?', options: { mon: 'Monday', fri: 'Friday' }, required: true }) }, button: 'x', sent: 'x', failed: 'x' };
  const config = defineConfig({ site, types: {}, forms: { ask: form } });
  const send = (...days: string[]) => {
    const data = new FormData();
    for (const day of days) data.append('days', day);
    const { message, problems } = newMessage(formIn(config, 'ask'), typedIn(data));
    return [readMessage(config, message).parts.map(({ value }) => value), problems.map(({ code }) => code)];
  };
  assert.deepEqual(send('fri', 'mon'), [[['mon', 'fri']], []]);
  assert.deepEqual(send('mon'), [[['mon']], []]);
  assert.deepEqual(send(), [[], ['required']]);
  assert.deepEqual(send('nope'), [[], ['required']]);
  // A stranger can store anything.
  const stored = (days: unknown) => readMessage(config, { form: 'ask', language: 'en', fields: JSON.stringify({ days }) }).parts;
  for (const junk of ['mon', [], ['nope'], [{ mon: 1 }], { mon: true }, 5]) assert.deepEqual(stored(junk), []);
  // The developer took the field away. Then the answers are still there, as text.
  const without = defineConfig({ site, types: {}, forms: { ask: { ...form, fields: { name: field.text({ label: 'x' }) } } } });
  const old = readMessage(without, { form: 'ask', language: 'en', fields: JSON.stringify({ days: ['mon', 'fri', { a: 1 }] }) });
  assert.deepEqual(old.parts.map(({ value }) => value), ['mon, fri']);
});
