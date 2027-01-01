/**
 * Makes the release on GitHub, with its tag and its text. Only the job "release" in
 * .github/workflows/test.yml runs this, after all tests. It uses no packages, because it has the
 * right to change the repository.
 *
 * It only does something when CHANGELOG.md has a heading for this version, which `npm run release`
 * makes, and when that release isn't there yet.
 */
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { VERSION } from '../packages/core/src/version.ts';
import { notesOf } from './changelog.ts';

const notes = notesOf(readFileSync('CHANGELOG.md', 'utf8'), VERSION);
const commit = process.env.GITHUB_SHA;
const gh = (options: string[], input?: string) => {
  const { status, stdout, stderr } = spawnSync('gh', options, { encoding: 'utf8', input });
  if (status !== 0) throw new Error(`"gh ${options[0]} ${options[1]}" failed.\n${stderr}`);
  return stdout;
};

if (!commit) throw new Error('This only runs on GitHub. To make a new version, use "npm run release".');
if (!notes) console.log(`${VERSION} isn't ready to release: CHANGELOG.md has no text for it.`);
else if ((JSON.parse(gh(['release', 'list', '--limit', '1000', '--json', 'tagName'])) as { tagName: string }[]).some(({ tagName }) => tagName === `v${VERSION}`)) {
  console.log(`${VERSION} is released already.`);
} else {
  // Versions that start with 0 are a preview, and GitHub shows them as one.
  gh(['release', 'create', `v${VERSION}`, '--target', commit, '--title', `Lampion ${VERSION}`, '--notes-file', '-', ...(VERSION.startsWith('0.') ? ['--prerelease'] : [])], notes);
  // Only now the owners of a website may hear about it. GitHub doesn't start this by itself.
  gh(['workflow', 'run', 'docs.yml', '--ref', 'main']);
  console.log(`Released ${VERSION}.`);
}
