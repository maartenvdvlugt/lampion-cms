/**
 * Gives a website the version of Lampion in this folder: `npm run update -- ../my-website`
 *
 * It changes the packages, the security rules and the headers of the admin. It never touches
 * the pages, the config or the other packages of the website. See docs/updating.md.
 */
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync, cpSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { isOlder, isVersion, VERSION } from '../packages/core/src/version.ts';
import { buildPackages } from './packages.ts';
import { copyRules, hostingFor, ourPackages, readJson, withNewHeaders } from './website-files.ts';

const given = process.argv[2];
if (given === undefined) stop('Say which website to update, such as: npm run update -- ../my-website');
// npm runs this in the folder of Lampion, and not in the one you are in.
const folder = resolve(process.env.INIT_CWD ?? '.', given);
const at = (file: string) => join(folder, file);
const manifest = existsSync(at('package.json')) ? readJson(at('package.json')) : {};
const had = /^file:lampion\/lampion-cms-core-(.+)\.tgz$/.exec(manifest.dependencies?.['@lampion-cms/core'] ?? '')?.[1];
if (!isVersion(had)) stop(`${folder} isn't a website made with "npm run new".`);
// A preview changes without a new number, so that one can always be done again.
if (had === VERSION && !VERSION.startsWith('0.')) stop(`This website has version ${VERSION} already. Is there a newer one? Then run "npm run newest" here first.`);
if (isOlder(VERSION, had)) stop(`This website has version ${had}, and this folder only ${VERSION}. Run "npm run newest" here first.`);

console.log(`\n  Updating from ${had} to ${VERSION}. One moment.`);
// First make everything, so a mistake leaves the website as it was.
const made = mkdtempSync(join(tmpdir(), 'lampion-'));
const files = buildPackages(made);
for (const file of readdirSync(at('lampion'))) if (/^lampion-cms-.*\.tgz$/.test(file)) rmSync(at(`lampion/${file}`));
for (const file of files) cpSync(join(made, file), at(`lampion/${file}`));
rmSync(made, { recursive: true });
// npm remembers what was in a file with this name, and would refuse or ignore the new one.
if (existsSync(at('package-lock.json'))) {
  const lock = readJson(at('package-lock.json'));
  for (const name of Object.keys(lock.packages ?? {})) if (name.startsWith('node_modules/@lampion-cms/')) delete lock.packages[name];
  writeFileSync(at('package-lock.json'), `${JSON.stringify(lock, null, 2)}\n`);
}
for (const old of ['node_modules/@lampion-cms', 'node_modules/.package-lock.json']) rmSync(at(old), { recursive: true, force: true });

const json = (file: string, value: unknown) => writeFileSync(at(file), `${JSON.stringify(value, null, 2)}\n`);
json('package.json', { ...manifest, dependencies: { ...manifest.dependencies, ...ourPackages(files) } });
copyRules(folder);

const firebase = readJson(at('firebase.json'));
const mine = firebase.hosting?.headers?.find(({ source }: { source: string }) => source === '**');
const website = /frame-src ([^ ;"]+)/.exec(JSON.stringify(mine ?? ''))?.[1];
if (mine && website) {
  mine.headers = withNewHeaders(mine.headers, hostingFor(website).headers[0]!.headers);
  json('firebase.json', firebase);
}

// Before 1.0.0, a new website kept a made-up address here. Online, the admin could then show no preview.
const forgotten = existsSync(at('next.config.ts')) && readFileSync(at('next.config.ts'), 'utf8').includes('my-project.web.app');

// Works as before, but leaves out the drafts of what has no page of its own.
const old = existsSync(at('app/preview.tsx')) && readFileSync(at('app/preview.tsx'), 'utf8').includes('lampion.previewOf(');

console.log(`
  Done. Next, in ${given}:

    npm install
    npm run typecheck

  Then try it, and put it online as in docs/updating.md.${mine && website ? '' : `
  Your admin has its own headers. Compare them with docs/hosting-the-admin.md.`}${forgotten ? `

  One thing to repair first: next.config.ts says https://my-project.web.app. Without the address of
  your own admin there, Preview doesn't work online. Take the address from project.ts:

    import { adminAddress } from './project.ts';
    export default withLampion({ admin: adminAddress });` : ''}${old ? `

  New: Preview can also show content without a page of its own, such as reviews, before it is
  published. In app/preview.tsx, replace the lines inside the function by:

    return lampion.preview(given, path, (item, from) => <Show item={item} from={from} />);

  Then let <Show> read other content with "from", as in "Preview" in docs/nextjs.md.` : ''}
`);

function stop(why: string): never {
  console.error(`\n  ${why}\n`);
  process.exit(1);
}
