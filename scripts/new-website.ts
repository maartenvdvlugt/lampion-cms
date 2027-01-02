/**
 * Makes a new website with Lampion: `npm run new -- ../my-website`
 *
 * Lampion isn't on npm yet. So the packages go along as files in the folder `lampion` of the
 * new website. Your host can then install them too.
 */
import { cpSync, existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { basename, join, resolve } from 'node:path';
import { createInterface } from 'node:readline/promises';
import { buildPackages } from './packages.ts';
import { copyRules, fillProject, hostingFor, isProjectId, NO_PROJECT, ourPackages, root } from './website-files.ts';

const given = process.argv[2];
if (given === undefined) stop('Say where the website should go, such as: npm run new -- ../my-website');
// npm runs this in the folder of Lampion, and not in the one you are in.
const folder = resolve(process.env.INIT_CWD ?? '.', given);
if (`${folder}/`.startsWith(root)) stop('Choose a folder outside the one of Lampion, such as ../my-website');
if (existsSync(folder) && readdirSync(folder).length > 0) stop(`${folder} isn't empty. Choose a new folder.`);

let [name = '', project = '', domain = ''] = process.argv.slice(3);
if (name.trim() === '') {
  // Such as an AI assistant, which would get a website with a made-up name.
  if (!process.stdin.isTTY) stop('Nobody can answer questions here. So also give the name, the Project ID, and your own domain. Leave out what you don\'t have yet, as "":\n\n    npm run new -- ../my-website "Kade Cycles" kade-cycles-1a2b3 kadecycles.com');
  const ask = createInterface({ input: process.stdin, output: process.stdout });
  name = await ask.question('What is the name of the website, such as Kade Cycles? ');
  project = await ask.question('What is the Project ID in the Firebase console? Leave it empty if you have none yet. ');
  domain = await ask.question('What is your own domain, such as kadecycles.com? Leave it empty if you have none yet. ');
  ask.close();
}
name = name.trim() || 'My website';
project = project.trim() || NO_PROJECT;
const website = websiteAt(domain);
if (!isProjectId(project)) stop(`"${project}" isn't a Project ID. It has only small letters, digits and "-", such as kade-cycles-1a2b3.`);

console.log('\n  Making the website. One moment.');
cpSync(join(root, 'starter'), folder, { recursive: true });
const files = buildPackages(join(folder, 'lampion'));

const change = (file: string, edit: (text: string) => string) => writeFileSync(join(folder, file), edit(readFileSync(join(folder, file), 'utf8')));
const json = (file: string, value: unknown) => writeFileSync(join(folder, file), `${JSON.stringify(value, null, 2)}\n`);

copyRules(folder);
json('firebase.json', {
  firestore: { rules: 'firebase/firestore.rules', indexes: 'firebase/firestore.indexes.json' },
  storage: { rules: 'firebase/storage.rules' },
  functions: { source: 'plugins', ignore: ['node_modules', '*.ts', '*.log', '.*'] },
  hosting: hostingFor(website),
});
// In quotes in the code, so a name with a quote stays one text.
change('lampion.config.ts', (text) => text.replace("'My website'", () => JSON.stringify(name)).replace('https://my-website.example', website));
// The name below the icon, for who puts the admin on the home screen of a phone.
change('admin/public/manifest.webmanifest', (text) => text.replace('"My website"', () => JSON.stringify(name)));
change('project.ts', (text) => text.replace('my-website.example', new URL(website).hostname.replace(/^www\./, '')));

fillProject(folder, { projectId: project });

const versions = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')).devDependencies as Record<string, string>;
const next = JSON.parse(readFileSync(join(root, 'examples/nextjs/package.json'), 'utf8')).dependencies as Record<string, string>;
const pick = (from: Record<string, string>, ...names: string[]) => Object.fromEntries(names.map((one) => [one, from[one]!]));
json('package.json', {
  name: basename(folder).toLowerCase().replace(/[^a-z0-9-]+/g, '-').replace(/^-+/, '') || 'my-website',
  private: true,
  type: 'module',
  engines: { node: '>=24' },
  scripts: {
    dev: 'next dev',
    build: 'next build',
    start: 'next start',
    admin: 'vite admin',
    typecheck: 'tsc',
    'deploy:rules': `npx firebase-tools@${versions['firebase-tools']} deploy --only firestore`,
    'deploy:storage': `npx firebase-tools@${versions['firebase-tools']} deploy --only storage`,
    'deploy:plugins': `npm install --prefix plugins && vite build plugins && npx firebase-tools@${versions['firebase-tools']} deploy --only functions`,
    'deploy:admin': `vite build admin && npx firebase-tools@${versions['firebase-tools']} deploy --only hosting`,
  },
  dependencies: {
    ...ourPackages(files),
    ...pick(next, 'next', 'react', 'react-dom'),
  },
  devDependencies: pick(versions, '@types/node', '@types/react', '@types/react-dom', 'typescript', 'vite'),
});
// Google only gets the folder `plugins`, and installs these itself. The website doesn't need them.
json('plugins/package.json', {
  private: true,
  type: 'module',
  main: 'dist/index.js',
  engines: { node: '24' },
  dependencies: pick(versions, 'firebase-admin', 'firebase-functions'),
});
cpSync(join(folder, '.npmrc'), join(folder, 'plugins/.npmrc'));
// npm leaves a file with this name out of a package, so it has another name in the starter.
change('AGENTS.md', () => /```md\n([\s\S]*)\n```/.exec(readFileSync(join(root, 'docs/ai-instructions-for-websites.md'), 'utf8'))![1] + '\n');

console.log(`
  Done. Next:

    cd ${given}
    npm install
${project === NO_PROJECT ? `
  There is no Firebase project in it yet. That goes in project.ts and .firebaserc.
` : ''}
  Then go on with step 2 of the manual: docs/set-up.md in the folder of Lampion.
`);

/** From what someone types, such as "www.kadecycles.com/", to the address of the website. */
function websiteAt(typed: string): string {
  const text = typed.trim().toLowerCase();
  if (text === '') return 'https://my-website.example';
  const host = /^(?:https?:\/\/)?((?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+[a-z][a-z0-9-]*[a-z0-9])\.?\/?$/.exec(text)?.[1];
  return host ? `https://${host}` : stop(`"${typed}" isn't a domain. It looks like kadecycles.com.`);
}

function stop(why: string): never {
  console.error(`\n  ${why}\n`);
  process.exit(1);
}
