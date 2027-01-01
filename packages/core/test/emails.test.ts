import assert from 'node:assert/strict';
import { test } from 'node:test';
import { defineConfig, emailHtml, emailText, parseWords, standardWords, wordsFor } from '../src/index.ts';
import { isButtonColor } from '../src/emails.ts';

const config = defineConfig({ site: { name: 'x', url: 'https://example.com', language: 'nl-NL', otherLanguages: { 'nl-BE': {}, de: {} } }, types: {} });
const words = (text: string) => ({ subject: text, text, button: text, after: '' });

test('emails: words from an owner never become HTML, and the button never another link', () => {
  const evil = '"><script>alert(1)</script><a href="https://evil.example">\'&';
  const html = emailHtml({ language: 'nl', site: evil, words: { subject: evil, text: evil, button: evil, after: evil }, link: 'https://example.com/?a="&b=1', color: '#22313a' });
  assert.doesNotMatch(html, /<script|href="https:\/\/evil/);
  assert.equal(html.match(/<a /g)?.length, 1);
  assert.match(html, /href="https:\/\/example\.com\/\?a=&quot;&amp;b=1"/);
  for (const link of ['javascript:alert(1)', 'data:text/html,x', '']) {
    assert.throws(() => emailHtml({ language: 'nl', site: 'x', words: words('a'), link, color: '#22313a' }));
  }
  assert.match(emailText({ language: 'nl', site: 'Shop', words: words('a'), link: 'https://example.com', color: '' }), /^Shop\n\na\n\na:\nhttps:\/\/example\.com$/);
});

test('emails: stored words are read as text, with a maximum, or not at all', () => {
  assert.equal(parseWords(null), null);
  assert.equal(parseWords({ ...words('a'), button: ' ' }), null);
  assert.equal(parseWords({ ...words('a'), text: { a: 1 } }), null);
  assert.deepEqual(parseWords({ ...words('a'), subject: 'a\r\nBcc: b\u202e', text: 'one\r\n\r\ntwo', after: 7 }), { subject: 'a Bcc: b', text: 'one\n\ntwo', button: 'a', after: '' });
  assert.equal(parseWords({ ...words('a'), text: 'x'.repeat(100_000) })?.text.length, 2000);
});

test('emails: everyone gets their own language, or the closest one', () => {
  const get = (language: string, own: Record<string, unknown> = {}) => {
    const { words: found, language: inLanguage } = wordsFor(config, 'password', language, own);
    return [found.subject, inLanguage];
  };
  const dutch = standardWords('password', 'nl').subject;
  const english = standardWords('password', 'en').subject;
  assert.deepEqual(get('nl-BE'), [dutch, 'nl-BE']);
  assert.deepEqual(get('nl-BE', { 'password_nl-NL': words('own') }), ['own', 'nl-NL']);
  assert.deepEqual(get('nl', { 'password_nl-NL': words('own') }), ['own', 'nl-NL']);
  assert.deepEqual(get('en', { 'password_nl-NL': words('own') }), [english, 'en']);
  assert.deepEqual(get('de'), [dutch, 'nl-NL']);
  assert.deepEqual(get('de', { password_de: words('eigen') }), ['eigen', 'de']);
  assert.deepEqual(get('de', { password_de: { subject: 'half' }, 'password_nl-NL': words('own') }), ['own', 'nl-NL']);
});

test('emails: a button has a color that white words are easy to read on', () => {
  for (const good of ['#22313a', '#1d4ed8', '#000000']) assert.ok(isButtonColor(good), good);
  for (const bad of ['#ffffff', '#e3a03a', 'red', '#22313a;background:url(https://evil.example)', '#22313', '']) assert.ok(!isButtonColor(bad), bad);
});
