import assert from 'node:assert/strict';
import { test } from 'node:test';
import { LANGUAGES, TEXTS } from '../src/texts.ts';

const leaves = (value: unknown): string[] =>
  typeof value === 'string' ? [value] : typeof value === 'object' && value !== null ? Object.values(value).flatMap(leaves) : [];

test('help: every button and screen that it names exists, in every language', () => {
  for (const language of LANGUAGES) {
    const { help, ...others } = TEXTS[language];
    const names = new Set(leaves(others));
    const steps = [...leaves(help), ...help.listSteps('X', 'Y')].join(' ');
    const named = [...steps.matchAll(/“([^”]+)”/g)].map(([, name]) => name!);
    assert.ok(named.length > 12);
    for (const name of named) assert.ok(names.has(name), `${language}: “${name}”`);
  }
});
