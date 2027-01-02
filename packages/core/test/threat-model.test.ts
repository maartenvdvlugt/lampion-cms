/** Keeps docs/threat-model.md true: everything that is stored is in it, and the tests it names exist. */
import assert from 'node:assert/strict';
import { globSync, readFileSync } from 'node:fs';
import { test } from 'node:test';

const root = new URL('../../../', import.meta.url);
const read = (file: string) => readFileSync(new URL(file, root), 'utf8');
const model = read('docs/threat-model.md');

test('threat model: every path in the security rules is in "What is stored"', () => {
  const table = /^## What is stored\n([^]*?)^## /m.exec(model)?.[1] ?? '';
  const described = [...table.matchAll(/^\| `([^`]+)`( in Storage)?/gm)].map(([, path, files]) => `${files ? 'storage' : 'firestore'} ${path}`);
  // "team" for `match /team/{uid}`, and "settings/visitors" for a path without a variable at the end.
  const stored = ['firestore', 'storage'].flatMap((name) =>
    [...read(`firebase/${name}.rules`).matchAll(/^\s*match \/(?!databases|b\/|\{document=\*\*\})(\S+)/gm)].map(
      ([, path]) => `${name} ${path!.replace(/\/\{\w+\}$/, '')}`,
    ),
  );
  assert.ok(stored.length > 9);
  assert.deepEqual(described.toSorted(), stored.toSorted());
});

test('threat model: every test that it names exists, and every scenario names one', () => {
  const scenarios = /^## What someone could try\n([^]*?)^## /m.exec(model)?.[1]?.split(/^### /m).slice(1) ?? [];
  assert.ok(scenarios.length > 7);
  for (const scenario of scenarios) {
    const named = [...scenario.matchAll(/^- `([^`]+\.test\.ts)`: (.+)$/gm)];
    // Costs can't be stopped by our code, and the page says so.
    assert.ok(named.length > 0 || scenario.includes('Nothing stops this completely'), scenario.split('\n')[0]);
    for (const [, file, name] of named) assert.ok(read(file!).includes(`test('${name}'`), `${file}: ${name}`);
  }
});

test('content never becomes HTML', () => {
  const files = globSync(['packages/*/src/**/*', 'examples/**/*', 'starter/**/*'], {
    cwd: root,
    exclude: (name) => /node_modules|\.next|\bdist\b/.test(name),
  }).map((name) => name.replaceAll('\\', '/')).filter((name) => /\.(tsx?|m?js|html)$/.test(name));
  assert.ok(files.length > 50);
  const found = files.flatMap((file) =>
    read(file).split('\n').flatMap((line) =>
      /dangerouslySetInnerHTML|(inner|outer)HTML\s*\+?=|insertAdjacentHTML|createContextualFragment|document\.write|srcDoc|\beval\(|new Function\(/i.test(line)
        ? [`${file}: ${line.trim()}`]
        : [],
    ),
  );
  // The two texts for search engines, which can't close their own script. See `inScript`.
  assert.equal(found.length, 2, found.join('\n'));
  for (const one of found) assert.match(one, /^packages\/next\/src\/index\.tsx: \{\w+ && <script type="application\/ld\+json" dangerouslySetInnerHTML=\{\{ __html: (websiteData\(config\)|about) \}\} \/>\}$/);
});
