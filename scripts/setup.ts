/**
 * Sets up Firebase for a website: `npm run setup -- ../my-website`
 *
 * It looks first, says what it will do, and only does that after a yes. See docs/set-up.md.
 */
import { randomBytes } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { createInterface } from 'node:readline/promises';
import { parseArgs } from 'node:util';
import { firebaseAs, googleAs, hasLogin, loggedIn, logIn } from './setup/google.ts';
import { carryOut, look, plan, Stop, type Wish } from './setup/steps.ts';
import { fillProject, NO_PROJECT, readJson, root } from './website-files.ts';

const PLACES = [
  ['eur3', 'Europe'],
  ['nam5', 'North America'],
  ['southamerica-east1', 'South America'],
  ['asia-southeast1', 'Asia (Singapore)'],
  ['asia-south1', 'India'],
  ['australia-southeast1', 'Australia'],
] as const;
const HELP = `
  npm run setup -- ../my-website [options]

    --project      The Project ID. A new one is made when it doesn't exist
    --location     Where the database goes, such as eur3. It can't change later
    --owner-email  Who may change everything in the admin
    --owner-name   The name of that person
    --account      Which Google login to use, when this computer has more than one
    --yes          Do it. Without this, and without a terminal, it only says what it would do`;

const terminal = process.stdin.isTTY && process.stdout.isTTY ? createInterface({ input: process.stdin, output: process.stdout }) : null;

let options;
try {
  const text = { type: 'string' } as const;
  options = parseArgs({ allowPositionals: true, options: { project: text, location: text, 'owner-email': text, 'owner-name': text, account: text, yes: { type: 'boolean' }, help: { type: 'boolean' } } });
} catch (error) {
  stop(`${(error as Error).message}\n${HELP}`);
}
const { values: given, positionals } = options;
if (given.help || positionals.length !== 1) stop(`Say which website it is for.\n${HELP}`);
// npm runs this in the folder of Lampion, and not in the one you are in.
const folder = resolve(process.env.INIT_CWD ?? '.', positionals[0]!);
const at = (file: string) => join(folder, file);
if (!existsSync(at('.firebaserc')) || !existsSync(at('firebase/firestore.rules'))) stop(`${folder} isn't a website made with "npm run new".`);
const rules = readFileSync(at('firebase/firestore.rules'), 'utf8');
const sameLines = (text: string) => text.replaceAll('\r\n', '\n');
if (sameLines(rules) !== sameLines(readFileSync(join(root, 'firebase/firestore.rules'), 'utf8'))) {
  stop(`The security rules of this website aren't the ones of this version of Lampion.
  Run "npm run update -- ${positionals[0]}" first. Did someone change them? Then put the old ones back.`);
}

const say = (text: string) => console.log(text.replace(/^(?=.)/gm, '  '));
/** Asks until the answer is fine. Without a terminal, it says which option is missing. */
async function ask(question: string, option: string, check: (answer: string) => string | null, standard = ''): Promise<string> {
  const now = given[option as 'project'];
  if (now !== undefined) {
    const wrong = check(now.trim());
    if (wrong) stop(`--${option}: ${wrong}`);
    return now.trim();
  }
  if (!terminal) stop(`Add --${option}. ${question}`);
  for (;;) {
    const answer = (await terminal.question(`\n  ${question}${standard && ` (Enter for ${standard})`}\n  > `)).trim() || standard;
    const wrong = check(answer);
    if (!wrong) return answer;
    say(wrong);
  }
}

try {
  await setUp();
  terminal?.close();
} catch (error) {
  stop(error instanceof Stop ? error.message : `${(error as Error).message}\n\n  Nothing is lost. Run the same command again: it goes on where it stopped.`);
}

async function setUp(): Promise<void> {
  // ---------- Who ----------
  if (!given.account && !loggedIn()) {
    if (!terminal) {
      stop(`Nobody is logged in to Google here, and only you can do that. In your own terminal,
  in the folder of Lampion, run:

    npx firebase login

  Then run this command again.`);
    }
    say('\nFirst log in to Google, in your browser. Use the account that gets the Firebase project.\n');
    terminal.pause();
    await logIn(folder);
    terminal.resume();
  }
  const account = given.account ?? loggedIn();
  if (!account || !hasLogin(account)) stop(`${account ?? 'This computer'} has no login here. In the folder of Lampion, run: npx firebase login:add`);

  // ---------- What ----------
  const inFiles: string = readJson(at('.firebaserc')).projects?.default ?? NO_PROJECT;
  // Until there is an apiKey, the Project ID is only a plan, and another one is fine.
  const isFixed = inFiles !== NO_PROJECT && !/apiKey: 'paste it here'/.test(readFileSync(at('project.ts'), 'utf8'));
  if (isFixed && given.project && given.project !== inFiles) stop(`This website belongs to the project ${inFiles} already.`);
  const siteName = /name: (?:'([^']*)'|"((?:[^"\\]|\\.)*)")/.exec(readFileSync(at('lampion.config.ts'), 'utf8'));
  const name = nameOf(siteName?.[1] ?? siteName?.[2] ?? '');
  const isId = (id: string) => (/^[a-z][a-z0-9-]{4,28}[a-z0-9]$/.test(id) ? null : 'A Project ID has 6 to 30 small letters, digits and "-", such as kade-cycles-1a2b3.');
  const asks = inFiles === NO_PROJECT || given.project !== undefined;
  if (asks && terminal && !given.project) say('\nDo you have a Firebase project for this website already? Then type its Project ID.');
  const projectId = asks ? await ask('Which Project ID?', 'project', isId, terminal ? idFor(name) : '') : inFiles;

  const google = googleAs(account, projectId);
  const wish: Wish = { projectId, name, location: null, owner: null };
  let found = await look(google, wish, rules);
  if (!found.database) {
    if (terminal && !given.location) say(`\nWhere are most visitors? The database goes there, and can't move later.\n${PLACES.map(([id, where]) => `  ${id.padEnd(22)}${where}`).join('\n')}\nAll places: https://firebase.google.com/docs/firestore/locations`);
    wish.location = await ask('Where should the database go?', 'location', (id) => (/^[a-z]+(-[a-z]+)?\d+$/.test(id) ? null : 'Type a name from the list, such as eur3.'));
  }
  if (!found.owner) {
    const email = (await ask('Who is the first owner of the website? Their email address:', 'owner-email', (one) => (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(one) ? null : 'That isn’t an email address.'), terminal ? account : '')).toLowerCase();
    const person = given['owner-name'] ?? (terminal ? await ask('Their name:', 'owner-name', (one) => (one ? null : 'Type a name.'), email.split('@')[0]) : email.split('@')[0]!);
    wish.owner = { email, name: person.trim().slice(0, 100) };
    found = await look(google, wish, rules);
  } else if (found.owner.login !== 'used') {
    wish.owner = { email: found.owner.email, name: found.owner.email.split('@')[0]! };
  }

  // ---------- Yes? ----------
  const steps = plan(found, wish);
  if (steps.length > 0) {
    say(`\nGoogle login: ${account}\nFirebase project: ${projectId}\n\nThis will happen:\n${steps.map((step, i) => `  ${i + 1}. ${step}`).join('\n')}\n\nAll of this fits in the free plan. It never switches on a paid one.`);
    if (!given.yes) {
      if (!terminal) return say('\nNothing has changed yet. Is this right? Then run the same command with --yes.');
      if (!/^y(es)?$/i.test((await terminal.question('\n  Go ahead? (yes or no) ')).trim())) return say('\nNothing has changed.');
    }
    say('\nOne moment. This takes a few minutes.\n');
  }

  // Before anything is made, so a second run knows which project it was.
  fillProject(folder, { projectId });
  const made = await carryOut(google, firebaseAs(account, projectId), found, wish, { folder, rules }, (done) => say(`✓ ${done}`));
  fillProject(folder, { projectId, apiKey: made.apiKey });
  // Usually the same name as the project, but someone else can have that one.
  writeFileSync(at('project.ts'), readFileSync(at('project.ts'), 'utf8').replace(`'https://${projectId}.web.app'`, `'https://${made.site}.web.app'`));
  if (steps.length === 0) say(`\n${projectId} has everything already. Nothing has changed there.`);
  say('✓ The project is filled in, in the files of the website');

  say(`
Done. Next:
${wish.owner ? `
  Open the email to ${wish.owner.email}, and choose a password. Is it not there? Look in the spam.
  Or choose "Forgot your password?" in the admin.
` : ''}
  In ${positionals[0]}: npm install, and then step 3 of docs/set-up.md.

  This computer stays logged in to Google, and who uses it can change all your projects there.
  Log out when you are finished: npx firebase logout`);
}

/** Google allows 4 to 30 letters, digits, spaces and a few signs. */
function nameOf(name: string): string {
  const clean = name.normalize('NFKD').replace(/[^A-Za-z0-9 '!-]/g, '').replace(/\s+/g, ' ').trim().slice(0, 30).trim();
  return clean.length < 4 ? `Website ${clean}`.trim() : clean;
}
function idFor(name: string): string {
  const start = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^[^a-z]+/, '').slice(0, 23).replace(/-+$/, '') || 'website';
  return `${start}-${randomBytes(3).toString('hex')}`;
}

function stop(why: string): never {
  terminal?.close();
  console.error(`\n  ${why}\n`);
  process.exit(1);
}
