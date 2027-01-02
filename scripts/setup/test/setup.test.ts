/** `npm run setup`, with the real Firebase command line and a made-up Google. */
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { test, type TestContext } from 'node:test';
import { kindOfRules } from '../steps.ts';
import { copyRules, fillProject, NO_PROJECT } from '../../website-files.ts';
import { ACCESS_TOKEN, empty, fakeGoogle, REFRESH_TOKEN } from './fake-google.ts';

const root = fileURLToPath(new URL('../../..', import.meta.url));
const ours = readFileSync(join(root, 'firebase/firestore.rules'), 'utf8');
const ID = 'kade-cycles-1a2b3';
const ALL = ['--project', ID, '--location', 'eur3', '--owner-email', 'Kim@kadecycles.example', '--owner-name', 'Kim'];

/** A new website, a computer that is logged in to Google, and Google. */
async function begin(t: TestContext, { login = true } = {}) {
  const google = await fakeGoogle();
  const folder = mkdtempSync(join(tmpdir(), 'lampion-'));
  t.after(() => {
    google.close();
    rmSync(folder, { recursive: true, force: true, maxRetries: 5 });
  });
  const website = join(folder, 'website');
  cpSync(join(root, 'starter'), website, { recursive: true });
  mkdirSync(join(website, 'firebase'));
  copyRules(website);
  fillProject(website, { projectId: NO_PROJECT });
  writeFileSync(join(website, 'firebase.json'), JSON.stringify({ firestore: { rules: 'firebase/firestore.rules', indexes: 'firebase/firestore.indexes.json' } }));
  mkdirSync(join(folder, 'home/configstore'), { recursive: true });
  if (login) writeFileSync(join(folder, 'home/configstore/firebase-tools.json'), JSON.stringify({ user: { email: 'dev@example.com' }, tokens: { refresh_token: REFRESH_TOKEN }, usage: false }));
  /** Without a terminal, like a coding assistant. */
  const run = (...options: string[]) =>
    new Promise<{ code: number | null; said: string }>((resolve) => {
      const env: NodeJS.ProcessEnv = { ...process.env, ...google.env, XDG_CONFIG_HOME: join(folder, 'home'), INIT_CWD: folder, NO_PROXY: '127.0.0.1', no_proxy: '127.0.0.1', NODE_NO_WARNINGS: '1', FIREBASE_TOKEN: 'another-login', GOOGLE_APPLICATION_CREDENTIALS: join(folder, 'a-key.json') };
      const child = spawn(process.execPath, [join(root, 'scripts/setup.ts'), 'website', ...options], { cwd: root, env, stdio: ['ignore', 'pipe', 'pipe'] });
      let said = '';
      child.stdout.on('data', (text) => (said += text));
      child.stderr.on('data', (text) => (said += text));
      child.on('exit', (code) => resolve({ code, said }));
    });
  const file = (name: string) => readFileSync(join(website, name), 'utf8');
  const changes = () => google.asked.filter(({ service, method, path }) => service !== 'token' && method !== 'GET' && !/:(lookup|runQuery|testIamPermissions|test)\b/.test(path));
  return { google, website, run, file, changes };
}

test('setup: from nothing to a project that is ready, and a second time changes nothing', async (t) => {
  const { google, run, file, changes } = await begin(t);

  // First only the plan.
  const asked = await run(...ALL);
  assert.equal(asked.code, 0, asked.said);
  assert.match(asked.said, /Google login: dev@example\.com/);
  assert.match(asked.said, /1\. Make a new Firebase project: My website \(kade-cycles-1a2b3\)/);
  assert.match(asked.said, /database in eur3.*can't change later/);
  assert.match(asked.said, /Nothing has changed yet/);
  assert.deepEqual(changes(), []);
  assert.match(file('project.ts'), /projectId: 'my-project'/);

  const made = await run(...ALL, '--yes');
  assert.equal(made.code, 0, made.said);
  const project = google.projects.get(ID)!;
  assert.deepEqual(project.database, { type: 'FIRESTORE_NATIVE', databaseEdition: 'STANDARD', locationId: 'eur3' });
  assert.equal(project.rules, ours);
  assert.deepEqual(project.config.signIn.email, { enabled: true, passwordRequired: true });
  assert.equal(project.config.passwordPolicyConfig.passwordPolicyEnforcementState, 'ENFORCE');
  assert.equal(project.config.passwordPolicyConfig.passwordPolicyVersions[0].customStrengthOptions.minPasswordLength, 12);
  assert.equal(project.config.emailPrivacyConfig.enableImprovedEmailPrivacy, true);
  assert.equal(project.sites[0]!.name, `projects/${ID}/sites/${ID}`);
  assert.equal(project.users.length, 1);
  assert.deepEqual(Object.fromEntries(project.team), { [project.users[0]!.localId]: { role: { stringValue: 'owner' }, email: { stringValue: 'kim@kadecycles.example' }, name: { stringValue: 'Kim' } } });
  assert.deepEqual(google.emails, [{ to: 'kim@kadecycles.example', kind: 'PASSWORD_RESET' }]);
  assert.match(file('project.ts'), new RegExp(`apiKey: 'AIza-${ID}'`));
  assert.match(file('project.ts'), new RegExp(`const admin = 'https://${ID}\\.web\\.app'`));
  assert.match(file('.firebaserc'), new RegExp(ID));

  // Once the owner has logged in, there is nothing left to do.
  project.users[0]!.lastLoginAt = '1798847640000';
  google.asked.length = 0;
  const again = await run('--yes');
  assert.equal(again.code, 0, again.said);
  assert.match(again.said, /has everything already/);
  assert.deepEqual(changes(), []);
  assert.equal(google.emails.length, 1);
});

test('setup: the database is closed until the rules are in, and the owner comes last', async (t) => {
  const { run, changes } = await begin(t);
  assert.equal((await run(...ALL, '--yes')).code, 0);
  const order = [/databases\?/, /releases/, /provisionFirebaseApp/, /config\?updateMask/, /documents\/team/, /\/accounts$/, /sendOobCode/].map((what) => changes().findIndex(({ path }) => what.test(path)));
  assert.ok(!order.includes(-1), order.join());
  assert.deepEqual(order, order.toSorted((a, b) => a - b));
});

test('setup: no password or token is ever shown, and the long-lived one only goes to the login of Google', async (t) => {
  const { google, run, file } = await begin(t);
  const { said } = await run(...ALL, '--yes');
  const { password } = google.projects.get(ID)!.users[0]!;
  assert.ok(password!.length > 40);
  for (const secret of [password!, REFRESH_TOKEN, ACCESS_TOKEN]) {
    assert.ok(!said.includes(secret));
    for (const name of ['project.ts', '.firebaserc', 'firebase.json']) assert.ok(!file(name).includes(secret));
  }
  for (const { service, authorization, body, path } of google.asked) {
    // Not with a key or another login that happens to be on this computer.
    assert.ok([undefined, `Bearer ${ACCESS_TOKEN}`, 'Bearer owner'].includes(authorization), authorization);
    if (service !== 'token') assert.ok(!JSON.stringify([authorization, body, path]).includes(REFRESH_TOKEN));
  }
  assert.equal(google.asked.find(({ path }) => path.includes('sendOobCode'))!.authorization, undefined);
});

test('setup: never touches a paid plan, and only asks Google for what it says', async (t) => {
  const { google, run } = await begin(t);
  await run(...ALL, '--yes');
  assert.ok(!google.asked.some(({ path, service }) => /billing|serviceAccounts|keys/i.test(`${service} ${path}`)));
  assert.deepEqual([...google.projects.get(ID)!.services], ['firestore.googleapis.com', 'firebaserules.googleapis.com', 'identitytoolkit.googleapis.com', 'firebasehosting.googleapis.com']);
});

test('setup: a login that a stranger made first never becomes the owner', async (t) => {
  const { google, run, changes } = await begin(t);
  google.projects.set(ID, { ...empty(), services: new Set(['identitytoolkit.googleapis.com']), config: { signIn: { email: { enabled: true } } }, users: [{ localId: 'stranger', email: 'kim@kadecycles.example', password: 'known' }] });
  const { code, said } = await run(...ALL, '--yes');
  assert.equal(code, 1);
  assert.match(said, /There is a login for kim@kadecycles\.example already, and it isn't an owner/);
  assert.deepEqual(changes(), []);
});

test('setup: stays away from a project that something else uses', async (t) => {
  const { google, run, changes } = await begin(t);
  const services = new Set(['firestore.googleapis.com']);
  const database = { type: 'FIRESTORE_NATIVE', locationId: 'nam5', databaseEdition: 'STANDARD' };
  for (const [project, why] of [
    [{ ...empty(), services, database, rules: 'service cloud.firestore { match /orders/{id} { allow read: if request.auth != null; } }' }, /aren't from Lampion/],
    [{ ...empty(), services, database: { ...database, type: 'DATASTORE_MODE' } }, /another kind of database/],
    [{ ...empty(), services, database: { ...database, databaseEdition: 'ENTERPRISE' } }, /another kind of database/],
  ] as const) {
    google.projects.set(ID, project);
    const { code, said } = await run(...ALL, '--yes');
    assert.equal(code, 1);
    assert.match(said, why);
  }
  assert.deepEqual(changes(), []);
});

test('setup: goes on where it stopped, with the same owner', async (t) => {
  const { google, run } = await begin(t);
  google.state.refuseNext = `projects/${ID}/accounts`;
  // The first question about a login is refused, right after the place on the team was made.
  google.projects.set(ID, { ...empty(), services: new Set(['firestore.googleapis.com', 'identitytoolkit.googleapis.com']) });
  const broken = await run(...ALL, '--yes');
  assert.equal(broken.code, 1, broken.said);
  assert.match(broken.said, /Run the same command again/);
  const before = [...google.projects.get(ID)!.team.keys()];
  assert.equal(before.length, 1);
  assert.equal(google.projects.get(ID)!.users.length, 0);
  const again = await run('--yes');
  assert.equal(again.code, 0, again.said);
  assert.deepEqual(google.projects.get(ID)!.users.map(({ localId }) => localId), before);
  assert.deepEqual([...google.projects.get(ID)!.team.keys()], before);
  assert.equal(google.emails.length, 1);
});

test('setup: what only a person can do is said, with the page for it', async (t) => {
  const out = await begin(t, { login: false });
  const { code, said } = await out.run(...ALL, '--yes');
  assert.equal(code, 1);
  assert.match(said, /npx firebase login/);
  assert.deepEqual(out.google.asked, []);

  const { google, run } = await begin(t);
  google.state.acceptedTerms = false;
  const terms = await run(...ALL, '--yes');
  assert.equal(terms.code, 1);
  assert.match(terms.said, /https:\/\/console\.firebase\.google\.com\/\?forceCheckTos=true/);
  google.state.acceptedTerms = true;
  const after = await run(...ALL.slice(2), '--yes');
  assert.equal(after.code, 0, after.said);

  // Without a terminal, a missing answer is an option to add, and never a guess.
  const { said: missing } = await (await begin(t)).run('--project', 'another-one', '--yes');
  assert.match(missing, /Add --location/);
  assert.match(missing, /can't move later|Where should the database go/);
});

test('setup: an address for the admin that someone else has', async (t) => {
  const { google, run, file } = await begin(t);
  google.takenSites.push(ID);
  const { code, said } = await run(...ALL, '--yes');
  assert.equal(code, 0, said);
  const site = google.projects.get(ID)!.sites[0]!.name.split('/').at(-1)!;
  assert.notEqual(site, ID);
  assert.match(file('project.ts'), new RegExp(`const admin = 'https://${site}\\.web\\.app'`));
});

test('setup: never puts in rules that were changed', async (t) => {
  const { google, website, run } = await begin(t);
  writeFileSync(join(website, 'firebase/firestore.rules'), ours.replace('allow delete: if ownerManages();', 'allow delete: if true;'));
  const { code, said } = await run(...ALL, '--yes');
  assert.equal(code, 1);
  assert.match(said, /rules of this website aren't the ones/);
  assert.deepEqual(google.asked, []);
});

test('setup: which rules may be replaced', () => {
  const closed = "rules_version = '2';\nservice cloud.firestore {\n  match /databases/{database}/documents {\n    // Nobody\n    match /{document=**} {\n      allow read, write: if false;\n    }\n  }\n}";
  assert.equal(kindOfRules(null, ours), 'none');
  assert.equal(kindOfRules(closed, ours), 'closed');
  assert.equal(kindOfRules(closed.replace('if false', 'if request.time < timestamp.date(2027, 2, 1)'), ours), 'other');
  assert.equal(kindOfRules(closed.replace('if false;', 'if false; allow get;'), ours), 'other');
  assert.equal(kindOfRules(closed.replace('if false', 'if false || true'), ours), 'other');
  assert.equal(kindOfRules(ours, ours), 'same');
  assert.equal(kindOfRules(ours.replace('isOwner()', 'isTeam()'), ours), 'older');
});
