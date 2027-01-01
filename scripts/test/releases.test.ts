import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { delimiter, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { test, type TestContext } from 'node:test';
import { VERSION } from '../../packages/core/src/version.ts';
import { notesOf, withRelease } from '../changelog.ts';
import { newestUpdates } from '../../docs-site/updates.ts';

const script = (name: string) => fileURLToPath(new URL(`../${name}`, import.meta.url));
const folderFor = (t: TestContext) => {
  const folder = mkdtempSync(join(tmpdir(), 'lampion-'));
  t.after(() => rmSync(folder, { recursive: true, force: true }));
  return folder;
};
const git = (cwd: string, ...options: string[]) => {
  const { status, stdout, stderr } = spawnSync('git', ['-c', 'user.name=Test', '-c', 'user.email=test@example.com', '-c', 'commit.gpgsign=false', '-c', 'tag.gpgsign=false', ...options], { cwd, encoding: 'utf8' });
  assert.equal(status, 0, stderr);
  return stdout.trim();
};

test('releases: the text of a version comes from the changelog', () => {
  const before = '# What is new\n\n## Not released yet\n\n- A new field.\n\n## 1.0.0\n\nThe first.\n';
  const after = withRelease(before, '1.1.0')!;
  assert.equal(notesOf(after, '1.1.0'), '- A new field.');
  assert.equal(notesOf(after, '1.0.0'), 'The first.');
  assert.equal(notesOf(after, 'Not released yet'), '');
  assert.equal(notesOf(after, '1.1'), null);
  assert.equal(withRelease(after, '1.2.0'), null);
  assert.notEqual(notesOf(readFileSync(script('../CHANGELOG.md'), 'utf8'), 'Not released yet'), null);
});

test('releases: made once, only with a text, and the owners hear about it after that', { skip: process.platform === 'win32' }, (t) => {
  const folder = folderFor(t);
  const log = join(folder, 'log');
  // A made-up "gh", which writes down what it was asked.
  writeFileSync(join(folder, 'gh'), `#!/bin/sh\necho "$@" >> "${log}"\n[ "$2" = list ] && echo "$THERE"\n[ "$2" = create ] && { [ -n "$BROKEN" ] && exit 1; cat >> "${log}"; }\nexit 0\n`);
  chmodSync(join(folder, 'gh'), 0o755);
  const publish = (changelog: string, more: Record<string, string> = {}) => {
    rmSync(log, { force: true });
    writeFileSync(join(folder, 'CHANGELOG.md'), changelog);
    const { status } = spawnSync(process.execPath, [script('publish-release.ts')], { cwd: folder, env: { ...process.env, PATH: `${folder}${delimiter}${process.env.PATH}`, GITHUB_SHA: 'abc', THERE: '[]', ...more } });
    return { status, asked: existsSync(log) ? readFileSync(log, 'utf8') : '' };
  };
  const ready = `## Not released yet\n\n## ${VERSION}\n\nWhat is new.\n`;
  const { status, asked } = publish(ready);
  assert.equal(status, 0);
  assert.match(asked, new RegExp(`release create v${VERSION} --target abc [\\s\\S]*What is new\\.[\\s\\S]*workflow run docs\\.yml`));
  assert.equal(publish('## Not released yet\n\nSomething.\n').asked, '');
  assert.doesNotMatch(publish(ready, { THERE: `[{"tagName":"v${VERSION}"}]` }).asked, /create|workflow/);
  const broken = publish(ready, { BROKEN: 'yes' });
  assert.notEqual(broken.status, 0);
  assert.doesNotMatch(broken.asked, /workflow/);
});

test('releases: developers and owners only get what is released', (t) => {
  const folder = folderFor(t);
  const [origin, mine] = [join(folder, 'origin'), join(folder, 'mine')];
  mkdirSync(origin);
  git(origin, 'init', '-q', '-b', 'main');
  const commit = (version: string) => {
    writeFileSync(join(origin, 'package.json'), JSON.stringify({ name: 'x', version }));
    writeFileSync(join(origin, 'updates.json'), JSON.stringify({ latest: version, security: '0.0.0' }));
    git(origin, 'add', '.');
    git(origin, 'commit', '-q', '-m', version);
  };
  commit('0.9.0');
  git(folder, 'clone', '-q', origin, mine);
  const newest = () => spawnSync(process.execPath, [script('newest.js')], { cwd: mine, encoding: 'utf8' });
  const has = () => JSON.parse(readFileSync(join(mine, 'package.json'), 'utf8')).version;

  // Without a release: the newest code, and nothing for the owners.
  commit('0.9.1');
  assert.equal(newest().status, 0);
  assert.equal(has(), '0.9.1');
  assert.deepEqual(JSON.parse(newestUpdates(mine)), { latest: '0.0.0', security: '0.0.0' });

  for (const version of ['1.9.0', '1.10.0']) {
    commit(version);
    git(origin, 'tag', `v${version}`);
  }
  git(origin, 'tag', 'v9.0.0-test');
  // A tag on code that was never on main itself, or that says it is another version.
  git(origin, 'checkout', '-q', '-b', 'other');
  commit('8.0.0');
  git(origin, 'tag', 'v8.0.0');
  git(origin, 'checkout', '-q', 'main');
  git(origin, 'tag', 'v7.0.0');
  commit('2.0.0');
  git(origin, 'merge', '-q', '--no-ff', '-s', 'ours', '-m', 'Merge', 'other');
  assert.equal(newest().status, 0);
  assert.equal(has(), '1.10.0');
  assert.equal(JSON.parse(newestUpdates(mine)).latest, '1.10.0');

  // From one release to the next, and never over your own work.
  git(origin, 'tag', 'v2.0.0');
  writeFileSync(join(mine, 'package.json'), '{}');
  assert.match(newest().stderr, /You changed something/);
  git(mine, 'restore', '.');
  assert.equal(newest().status, 0);
  assert.equal(has(), '2.0.0');
});
