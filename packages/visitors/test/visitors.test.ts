/** What a visitor reads. The login itself is tested in a browser: examples/test-next. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ACCOUNT_TEXTS, accountTexts } from '../src/texts.ts';
import { problemOf, statusOf } from '../src/visitors.ts';

const at = (days: number) => ({ toMillis: () => Date.now() + days * 86_400_000 });

test('where someone stands, the same as in the security rules', () => {
  assert.equal(statusOf({ audiences: {}, blocked: false }), 'waiting');
  assert.equal(statusOf({ audiences: { members: true }, blocked: false }), 'member');
  assert.equal(statusOf({ audiences: { members: at(1) }, blocked: false }), 'member');
  assert.equal(statusOf({ audiences: { members: at(-1) }, blocked: false }), 'waiting');
  assert.equal(statusOf({ audiences: { members: true }, blocked: true }), 'refused');
  // Stored data can be anything.
  assert.equal(statusOf({}), 'waiting');
  assert.equal(statusOf({ audiences: { members: 'yes' } }), 'waiting');
});

test('logging in never tells whether an address has an account', () => {
  const codes = ['auth/user-not-found', 'auth/wrong-password', 'auth/invalid-credential', 'auth/invalid-login-credentials', 'auth/user-disabled'];
  assert.deepEqual(codes.map(problemOf), codes.map(() => 'wrong'));
  assert.equal(problemOf('auth/network-request-failed'), 'offline');
  assert.equal(problemOf('auth/too-many-requests'), 'tooMany');
  assert.equal(problemOf('auth/password-does-not-meet-requirements'), 'weak');
  assert.equal(problemOf(''), 'other');
});

test('texts: each language has the same ones to fill in, and a website can use its own', () => {
  const holes = (text: string) => text.match(/\{\w+\}/g) ?? [];
  for (const [language, texts] of Object.entries(ACCOUNT_TEXTS)) {
    for (const [name, text] of Object.entries(ACCOUNT_TEXTS.en!)) {
      assert.deepEqual(holes(texts[name as 'email']), holes(text), `${language}: ${name}`);
      assert.ok(texts[name as 'email'], `${language}: ${name}`);
    }
  }
  assert.equal(accountTexts('nl-BE').logIn, 'Inloggen');
  assert.equal(accountTexts('fr').logIn, 'Log in');
  assert.equal(accountTexts('en', { logIn: 'Sign in' }).logIn, 'Sign in');
  assert.equal(accountTexts('en', { logIn: 'Sign in' }).logOut, 'Log out');
});
