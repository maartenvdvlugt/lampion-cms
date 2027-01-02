import assert from 'node:assert/strict';
import { globSync, readFileSync } from 'node:fs';
import { test } from 'node:test';
import { isOlder, isVersion, VERSION } from '../src/index.ts';

const root = new URL('../../../', import.meta.url);
const read = (file: string) => JSON.parse(readFileSync(new URL(file, root), 'utf8'));

test('version: the same in the code, every package and the file that admins read', () => {
  const updates = read('updates.json');
  assert.deepEqual(Object.keys(updates), ['latest', 'security']);
  assert.equal(updates.latest, VERSION, 'Use "npm run release" to change the version.');
  assert.ok(isVersion(updates.security) && !isOlder(VERSION, updates.security));
  const lock = read('package-lock.json').packages;
  for (const file of globSync(['packages/*/package.json', 'examples/nextjs/package.json'], { cwd: root }).map((name) => name.replaceAll('\\', '/'))) {
    const { version, dependencies = {} } = read(file);
    assert.equal(version, VERSION, file);
    assert.equal(lock[file.replace('/package.json', '')].version, VERSION, file);
    for (const [name, wanted] of Object.entries(dependencies)) if (name.startsWith('@lampion-cms/')) assert.equal(wanted, VERSION, `${name} in ${file}`);
  }
});

test('version: which one is older', () => {
  for (const [a, b] of [['0.9.0', '0.10.0'], ['0.9.9', '1.0.0'], ['1.2.3', '1.2.4'], ['9.0.0', '10.0.0']] as const) {
    assert.ok(isOlder(a, b) && !isOlder(b, a), `${a} ${b}`);
  }
  assert.ok(!isOlder('1.0.0', '1.0.0'));
  for (const bad of ['1.0', 'v1.0.0', '1.0.0-beta', '01.0.0', '1.0.0\n', ' 1.0.0', '9999999.0.0', 1, null, ['1.0.0']]) assert.ok(!isVersion(bad), String(bad));
});
