import assert from 'node:assert/strict';
import { globSync } from 'node:fs';
import { dirname, basename, join } from 'node:path';
import { test } from 'node:test';

test('files: a Mac and Windows see no two of them as one, also after building', () => {
  const files = globSync(['packages/**/*', 'starter/**/*', 'scripts/**/*', 'docs-site/*', 'docs/**/*', 'examples/**/*', 'firebase/**/*'], {
    cwd: new URL('../..', import.meta.url),
    exclude: (name) => /(^|[\\/])(node_modules|dist|\.next)$/.test(String(name)),
  });
  assert.ok(files.length > 200);
  const seen = new Map<string, string>();
  for (const file of files) {
    // Both media.ts and Media.tsx become a file media.js.
    const same = join(dirname(file), basename(file).replace(/\.tsx?$/, '.js')).toLowerCase();
    assert.equal(seen.get(same), undefined, `${file} and ${seen.get(same)} only differ in capitals or in .ts and .tsx. Give one another name.`);
    seen.set(same, file);
  }
});
