/**
 * Gets the newest release of Lampion, and its packages: `npm run newest`
 *
 * What is on `main` can be newer, but isn't finished. Until the first release you do get `main`.
 * Plain JavaScript without packages, because it runs before "npm install", also on an old Node.js.
 */
import { spawnSync } from 'node:child_process';

const windows = process.platform === 'win32';
const git = (...options) => {
  const { status, stdout, stderr } = spawnSync('git', options, { encoding: 'utf8' });
  if (status !== 0) stop(`Git stopped:\n\n${stderr || 'Git was not found. Install it from https://git-scm.com.'}`);
  return stdout.trim();
};

if (git('status', '--porcelain', '--untracked-files=no')) stop('You changed something in this folder. Save it with Git first, or put it back with "git restore .".');
git('fetch', '--quiet', '--tags', 'origin');
const newest = git('tag', '--list', '--sort=-version:refname').split('\n').find((tag) => /^v\d+\.\d+\.\d+$/.test(tag));
if (newest) git('checkout', '--quiet', newest);
else {
  git('checkout', '--quiet', 'main');
  git('merge', '--quiet', '--ff-only', 'origin/main');
}
console.log(`\n  ${newest ? `This is now Lampion ${newest.slice(1)}, the newest release.` : 'There is no release yet, so this is the newest code.'}\n`);
const { status } = spawnSync('npm', ['install'], { stdio: 'inherit', shell: windows });
process.exit(status ?? 1);

function stop(why) {
  console.error(`\n  ${why}\n`);
  process.exit(1);
}
