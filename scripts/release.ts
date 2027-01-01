/**
 * Gives Lampion a new version: `npm run release -- 1.2.0`, or with `--security` when it solves a
 * security problem. Only changes files. Once they are on main, GitHub makes the release by itself,
 * and then every admin tells its owners. See docs/architecture.md.
 */
import { globSync, readFileSync, writeFileSync } from 'node:fs';
import { withRelease } from './changelog.ts';
import { isOlder, isVersion, VERSION } from '../packages/core/src/version.ts';

const [next, option] = process.argv.slice(2);
if (!isVersion(next) || (option !== undefined && option !== '--security')) stop('Give the new version, such as: npm run release -- 1.2.0, with --security when it solves a security problem.');
if (!isOlder(VERSION, next)) stop(`The new version has to be higher than ${VERSION}.`);

const root = new URL('../', import.meta.url);
const change = (file: string, edit: (text: string) => string) => {
  const url = new URL(file, root);
  const text = readFileSync(url, 'utf8');
  const changed = edit(text);
  if (changed === text) stop(`Nothing to change in ${file}. Is ${VERSION} the version everywhere?`);
  writeFileSync(url, changed);
};
/** The version of our own packages, and where they need each other. Other packages keep theirs. */
const ours = (value: Record<string, any>) => {
  value.version = next;
  for (const name of Object.keys(value.dependencies ?? {})) if (name.startsWith('@lampion-cms/')) value.dependencies[name] = next;
};
const json = (file: string, edit: (value: any) => void) =>
  change(file, (text) => {
    const value = JSON.parse(text);
    edit(value);
    return `${JSON.stringify(value, null, 2)}\n`;
  });

change('CHANGELOG.md', (text) => withRelease(text, next) ?? stop('Write in CHANGELOG.md what is new first, under "Not released yet".'));
const packages = globSync(['packages/*/package.json', 'examples/nextjs/package.json'], { cwd: root }).map((file) => file.replaceAll('\\', '/'));
for (const file of packages) json(file, ours);
json('package-lock.json', ({ packages: all }) => packages.forEach((file) => ours(all[file.replace('/package.json', '')])));
change('packages/core/src/version.ts', (text) => text.replace(`VERSION = '${VERSION}'`, `VERSION = '${next}'`));
json('updates.json', (updates) => {
  updates.latest = next;
  if (option) updates.security = next;
});
console.log(`\n  Lampion is now ${next}. Merging this into main releases it, and then owners hear about it.${option ? '\n  For a security update also publish a security advisory on GitHub, after the release.' : ''}\n`);

function stop(why: string): never {
  console.error(`\n  ${why}\n`);
  process.exit(1);
}
