/**
 * Which release is the newest. A tag alone isn't enough, because a tag can point at any code, also
 * at code that nobody looked at. So it only counts when that code was on `main` itself, and says
 * that it is this version.
 *
 * Plain JavaScript without packages: `npm run newest` uses it before "npm install".
 */

/** @type {typeof import('./releases.d.ts').newestRelease} */
export function newestRelease(git, main) {
  const onMain = new Set(git('rev-list', '--first-parent', main).split('\n'));
  const tags = git('tag', '--list', '--sort=-version:refname').split('\n').filter((tag) => /^v\d+\.\d+\.\d+$/.test(tag));
  return tags.find((tag) => onMain.has(git('rev-parse', `refs/tags/${tag}^{commit}`).trim()) && versionIn(git, tag) === tag.slice(1));
}

function versionIn(git, tag) {
  // Git stops everything when a file isn't there.
  if (git('ls-tree', '--name-only', `refs/tags/${tag}`, 'updates.json') === '') return undefined;
  try {
    return JSON.parse(git('show', `refs/tags/${tag}:updates.json`)).latest;
  } catch {
    return undefined;
  }
}
