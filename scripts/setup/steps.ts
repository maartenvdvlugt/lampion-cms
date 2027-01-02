/**
 * What a Firebase project needs for Lampion: look what is there, say what is missing, and do that.
 *
 * Looking changes nothing. Whatever is there already stays, so running it twice is safe.
 */
import { randomBytes } from 'node:crypto';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { finished, patiently, Refused, type Firebase, type Google } from './google.ts';

export interface Wish {
  projectId: string;
  /** The name of a new project. */
  name: string;
  /** Where a new database goes. */
  location: string | null;
  owner: { email: string; name: string } | null;
}

export interface Found {
  project: 'none' | 'google' | 'firebase';
  database: { location: string } | null;
  rules: 'none' | 'closed' | 'same' | 'older';
  app: string | null;
  site: string | null;
  login: LoginSettings | null;
  owner: { uid: string; email: string; login: 'none' | 'never used' | 'used' } | null;
}
interface LoginSettings {
  signIn?: { email?: { enabled?: boolean; passwordRequired?: boolean } };
  passwordPolicyConfig?: { passwordPolicyEnforcementState?: string; forceUpgradeOnSignin?: boolean; passwordPolicyVersions?: { customStrengthOptions?: { minPasswordLength?: number } }[] };
  emailPrivacyConfig?: { enableImprovedEmailPrivacy?: boolean };
}

/** Something a person has to look at first. Nothing was changed because of it. */
export class Stop extends Error {}

export const consolePage = (projectId: string, page = ''): string => `https://console.firebase.google.com/project/${projectId}/${page}`;
/** Google only lets a person accept its terms, in the console, once for each account. */
export const TERMS = 'https://console.firebase.google.com/?forceCheckTos=true';
const SERVICES = ['firestore.googleapis.com', 'firebaserules.googleapis.com', 'identitytoolkit.googleapis.com', 'firebasehosting.googleapis.com'];
const MINIMUM = 12;
const DATABASE = 'databases/(default)';

/** Null when it isn't there, or when that part of the project isn't switched on yet. */
async function ifThere(question: Promise<any>): Promise<any> {
  try {
    return await question;
  } catch (error) {
    if (error instanceof Refused && (error.status === 404 || error.says('SERVICE_DISABLED'))) return null;
    throw error;
  }
}

// ---------- Look ----------

const withoutComments = (rules: string) => rules.replace(/\/\/.*$|\/\*[^]*?\*\//gm, '').replace(/\s+/g, ' ').trim();

/** Rules of something else are never replaced: there is another app in this project. */
export function kindOfRules(now: string | null, ours: string): Found['rules'] | 'other' {
  if (now === null) return 'none';
  if (withoutComments(now) === withoutComments(ours)) return 'same';
  if (/^\/\/ Lampion CMS: who may read and write what in the database\.$/m.test(now)) return 'older';
  // What Firebase puts in a new database: nobody can do anything.
  const allowed = withoutComments(now).match(/\ballow\b[^;]*;?/g) ?? [];
  return allowed.every((one) => /^allow [a-z, ]+: if false;$/.test(one)) ? 'closed' : 'other';
}

async function rulesNow(google: Google, projectId: string): Promise<string | null> {
  const release = await ifThere(google('rules', 'GET', `projects/${projectId}/releases/cloud.firestore`));
  if (!release) return null;
  const { source } = await google('rules', 'GET', release.rulesetName);
  return source.files.map(({ content }: { content: string }) => content).join('\n');
}

const loginOf = async (google: Google, projectId: string, by: { email: string[] } | { localId: string[] }) =>
  (await google('login', 'POST', `projects/${projectId}/accounts:lookup`, by)).users?.[0] ?? null;

export async function ownerNow(google: Google, projectId: string, email: string | undefined): Promise<Found['owner']> {
  const where = { fieldFilter: { field: { fieldPath: 'role' }, op: 'EQUAL', value: { stringValue: 'owner' } } };
  const answers: { document?: { name: string; fields: { email?: { stringValue?: string } } } }[] =
    (await ifThere(google('firestore', 'POST', `projects/${projectId}/${DATABASE}/documents:runQuery`, { structuredQuery: { from: [{ collectionId: 'team' }], where } }))) ?? [];
  const owners = answers.flatMap(({ document }) => (document ? [{ uid: document.name.split('/').at(-1)!, email: document.fields.email?.stringValue ?? '' }] : []));
  const owner = owners.find((one) => one.email === email) ?? owners[0];
  if (!owner) return null;
  const login = await ifThere(loginOf(google, projectId, { localId: [owner.uid] }));
  return { ...owner, login: !login ? 'none' : Number(login.lastLoginAt ?? 0) > Number(login.createdAt ?? 0) ? 'used' : 'never used' };
}

export async function look(google: Google, wish: Wish, ours: string): Promise<Found> {
  const { projectId } = wish;
  const none: Found = { project: 'none', database: null, rules: 'none', app: null, site: null, login: null, owner: null };
  const project = await google('projects', 'GET', `projects/${projectId}`).catch((error: unknown) => {
    // Google says "no access" when it doesn't exist, and when it belongs to someone else.
    if (error instanceof Refused && (error.status === 403 || error.status === 404)) return null;
    throw error;
  });
  if (!project) return none;
  if (project.lifecycleState !== 'ACTIVE') throw new Stop(`The project ${projectId} is being deleted. Choose another Project ID.`);
  if (!(await ifThere(google('firebase', 'GET', `projects/${projectId}`)))) return { ...none, project: 'google' };

  const [database, rules, apps, sites, login] = await Promise.all([
    ifThere(google('firestore', 'GET', `projects/${projectId}/${DATABASE}`)),
    rulesNow(google, projectId),
    google('firebase', 'GET', `projects/${projectId}/webApps?pageSize=100`),
    ifThere(google('hosting', 'GET', `projects/${projectId}/sites?pageSize=100`)),
    ifThere(google('loginSettings', 'GET', `projects/${projectId}/config`)),
  ]);
  if (database && (database.type !== 'FIRESTORE_NATIVE' || database.databaseEdition === 'ENTERPRISE')) {
    throw new Stop(`The project ${projectId} has another kind of database than Lampion needs. Make a new project for this website.`);
  }
  const kind = kindOfRules(rules, ours);
  if (kind === 'other') {
    throw new Stop(`The project ${projectId} has security rules that aren't from Lampion, so something else may use it.
  Make a new project for this website. Are you sure that nothing else uses it? Then put in
  the rules yourself, with "npm run deploy:rules" in the folder of the website.
  ${consolePage(projectId, 'firestore/rules')}`);
  }
  const ready: { appId: string; displayName?: string; state?: string }[] = (apps.apps ?? []).filter(({ state }: { state?: string }) => state !== 'DELETED');
  const found: Found = {
    project: 'firebase',
    database: database && { location: database.locationId },
    rules: kind,
    app: (ready.find(({ displayName }) => displayName === 'Lampion') ?? ready[0])?.appId ?? null,
    site: sites?.sites?.find(({ type }: { type: string }) => type === 'DEFAULT_SITE')?.name.split('/').at(-1) ?? null,
    login,
    owner: database ? await ownerNow(google, projectId, wish.owner?.email) : null,
  };
  const email = found.owner?.email || wish.owner?.email;
  if (email && found.owner?.login !== 'used' && login) await noStranger(google, projectId, email, found.owner?.uid);
  return found;
}

/**
 * Anyone can make a login in an open project, also with the address of someone else. So a login
 * that was there already never becomes the owner here: who made it may know its password.
 */
export async function noStranger(google: Google, projectId: string, email: string, uid: string | undefined): Promise<void> {
  const there = await ifThere(loginOf(google, projectId, { email: [email] }));
  if (!there || there.localId === uid) return;
  throw new Stop(`There is a login for ${email} already, and it isn't an owner.
  Did you make it yourself? Then finish it by hand, with docs/firebase-by-hand.md.
  If not, delete it here, and run this command again:
  ${consolePage(projectId, 'authentication/users')}`);
}

// ---------- Say ----------

const emailIsOn = (login: LoginSettings | null) => login?.signIn?.email?.enabled === true;
const isStrict = (login: LoginSettings | null) => {
  const policy = login?.passwordPolicyConfig;
  return policy?.passwordPolicyEnforcementState === 'ENFORCE' && policy.forceUpgradeOnSignin === true && (policy.passwordPolicyVersions?.[0]?.customStrengthOptions?.minPasswordLength ?? 0) >= MINIMUM;
};
const isPrivate = (login: LoginSettings | null) => login?.emailPrivacyConfig?.enableImprovedEmailPrivacy === true;

/** Everything that will change, in the order in which it happens. Empty when all is there. */
export function plan(found: Found, wish: Wish): string[] {
  const { projectId, location, owner } = wish;
  const steps: string[] = [];
  if (found.project === 'none') steps.push(`Make a new Firebase project: ${wish.name} (${projectId})`);
  if (found.project === 'google') steps.push(`Add Firebase to your Google Cloud project ${projectId}. This can't be undone`);
  if (!found.database) steps.push(`Make the database in ${location}, closed for everyone. The location can't change later`);
  if (found.rules !== 'same') steps.push(found.rules === 'older' ? "Replace Lampion's security rules with the ones of this website" : "Put in Lampion's security rules and indexes");
  if (!found.app) steps.push('Register the website with Firebase');
  if (!found.site) steps.push('Reserve a free address for the admin');
  if (!emailIsOn(found.login)) steps.push('Switch on logging in with an email address and password');
  if (!isStrict(found.login)) steps.push(`Ask for passwords of at least ${MINIMUM} characters, also from who has a shorter one now`);
  if (!isPrivate(found.login)) steps.push("Don't tell strangers which email addresses have a login");
  if (owner) {
    if (!found.owner) steps.push(`Make ${owner.email} the first owner, and send an email to choose a password`);
    else if (found.owner.login === 'none') steps.push(`Make the login of the owner ${found.owner.email}, and send an email to choose a password`);
    else if (found.owner.login === 'never used') steps.push(`Send ${found.owner.email} the email to choose a password again`);
  }
  return steps;
}

// ---------- Do ----------

export interface Result {
  apiKey: string;
  authDomain: string;
  site: string;
}

export async function carryOut(google: Google, firebase: Firebase, found: Found, wish: Wish, website: { folder: string; rules: string }, say: (done: string) => void): Promise<Result> {
  const { projectId, owner } = wish;

  if (found.project === 'none') {
    try {
      await finished(google, 'projects', await google('projects', 'POST', 'projects', { projectId, name: wish.name }));
    } catch (error) {
      if (error instanceof Refused && error.status === 409) throw new Stop(`The Project ID ${projectId} is taken, or it belongs to another Google account. Choose another one, with --project.`);
      if (error instanceof Refused && /terms of service/i.test(error.reasons.join())) throw new Stop(acceptTerms);
      throw error;
    }
  }
  if (found.project !== 'firebase') {
    try {
      // A project that was just made isn't known everywhere right away.
      await finished(google, 'firebase', await patiently(() => google('firebase', 'POST', `projects/${projectId}:addFirebase`, {}), (error) => found.project === 'none' && (error.status === 404 || error.status === 403) && !isAboutTerms(error)));
    } catch (error) {
      if (error instanceof Refused && isAboutTerms(error)) throw new Stop(acceptTerms);
      throw error;
    }
    say(`The project is ready: ${consolePage(projectId)}`);
  }

  if (!found.database || !found.site || !found.login || found.rules !== 'same') await finished(google, 'services', await patiently(() => google('services', 'POST', `projects/${projectId}/services:batchEnable`, { serviceIds: SERVICES })));
  if (!found.database) {
    await finished(google, 'firestore', await patiently(() => google('firestore', 'POST', `projects/${projectId}/databases?databaseId=(default)`, { type: 'FIRESTORE_NATIVE', databaseEdition: 'STANDARD', locationId: wish.location })));
    say('The database is there, and closed');
  }
  if (found.rules !== 'same') {
    await firebase(['deploy', '--only', 'firestore'], website.folder);
    // Nothing else goes on before the real rules are really there.
    if (kindOfRules(await rulesNow(google, projectId), website.rules) !== 'same') throw new Error(`The security rules in the project aren't the ones of this website. Look at ${consolePage(projectId, 'firestore/rules')}`);
    say('The security rules are in, and checked');
  }

  let app = found.app;
  if (!app) {
    await finished(google, 'firebase', await google('firebase', 'POST', `projects/${projectId}/webApps`, { displayName: 'Lampion' }));
    app = (await google('firebase', 'GET', `projects/${projectId}/webApps?pageSize=100`)).apps?.[0]?.appId;
    say('The website is registered');
  }
  const { apiKey, authDomain } = await google('firebase', 'GET', `projects/${projectId}/webApps/${app}/config`);
  if (!apiKey) throw new Error('Firebase gave no apiKey for the website. Run the same command again in a minute.');

  let site = found.site;
  if (!site) {
    const reserve = async (id: string): Promise<string> => (await patiently(() => google('hosting', 'POST', `projects/${projectId}/sites?siteId=${id}`, {}))).name.split('/').at(-1);
    site = await reserve(projectId).catch((error: unknown) => {
      // Someone else can have a website with that name.
      if (error instanceof Refused && (error.status === 400 || error.status === 409)) return reserve(`${projectId}-${randomBytes(2).toString('hex')}`);
      throw error;
    });
    say(`The admin will be at https://${site}.web.app`);
  }

  await settleLogin(google, firebase, found.login, projectId);
  if (!(emailIsOn(found.login) && isStrict(found.login) && isPrivate(found.login))) say('Logging in is set up');

  if (owner && found.owner?.login !== 'used') {
    await makeOwner(google, projectId, apiKey, found.owner, owner);
    say(`${found.owner?.email || owner.email} is the owner, and gets an email to choose a password`);
  }
  return { apiKey, authDomain: authDomain ?? `${projectId}.firebaseapp.com`, site };
}

const isAboutTerms = (error: Refused) => error.says('Tos Not Accepted') || /terms of service/i.test(error.reasons.join());
const acceptTerms = `Google first wants you to accept its terms, and only you can do that:
  1. Open ${TERMS}
  2. Accept the terms. You don't have to make a project there.
  3. Run the same command again. It goes on where it stopped.`;

async function settleLogin(google: Google, firebase: Firebase, before: LoginSettings | null, projectId: string): Promise<void> {
  const settings = `projects/${projectId}/config`;
  let now = before;
  if (!now) {
    // The first time, only the Firebase command line can switch it on without a paid plan.
    const folder = mkdtempSync(join(tmpdir(), 'lampion-'));
    try {
      writeFileSync(join(folder, 'firebase.json'), JSON.stringify({ auth: { providers: { emailPassword: true } } }));
      await firebase(['deploy', '--only', 'auth'], folder);
    } finally {
      rmSync(folder, { recursive: true, force: true });
    }
    now = (await patiently(() => google('loginSettings', 'GET', settings), (error) => error.status === 404 || error.says('SERVICE_DISABLED'))) as LoginSettings;
  }
  const change: LoginSettings = {
    // A password is always needed, so a link in an email alone never logs anyone in.
    ...(emailIsOn(before) ? {} : { signIn: { email: { enabled: true, passwordRequired: true } } }),
    ...(isStrict(now) ? {} : { passwordPolicyConfig: { passwordPolicyEnforcementState: 'ENFORCE', forceUpgradeOnSignin: true, passwordPolicyVersions: [{ customStrengthOptions: { ...now.passwordPolicyConfig?.passwordPolicyVersions?.[0]?.customStrengthOptions, minPasswordLength: MINIMUM } }] } }),
    ...(isPrivate(now) ? {} : { emailPrivacyConfig: { enableImprovedEmailPrivacy: true } }),
  };
  if (Object.keys(change).length === 0) return;
  const mask = Object.keys(change).map((key) => (key === 'signIn' ? 'signIn.email' : key));
  await google('loginSettings', 'PATCH', `${settings}?updateMask=${mask.join(',')}`, change);
  const after: LoginSettings = await google('loginSettings', 'GET', settings);
  if (!emailIsOn(after) || !isStrict(after) || !isPrivate(after)) throw new Error(`Firebase didn't keep the settings for logging in. Do that part by hand, with docs/firebase-by-hand.md: ${consolePage(projectId, 'authentication/settings')}`);
}

/**
 * The place on the team comes first, for an id that nobody can guess or choose. Only then a login
 * with that id, and only if nobody has that address yet. So a stranger never gets there first, and
 * a second run finishes what stopped halfway.
 *
 * Nobody knows the first password, not even this command after this line. The owner chooses one
 * with a link that only goes to their mailbox.
 */
export async function makeOwner(google: Google, projectId: string, apiKey: string, there: Found['owner'], wanted: { email: string; name: string }): Promise<void> {
  const uid = there?.uid ?? randomBytes(20).toString('hex');
  const email = there?.email || wanted.email;
  if (!there) {
    const fields = { role: { stringValue: 'owner' }, email: { stringValue: email }, name: { stringValue: wanted.name } };
    // Refused when it exists, so this never changes someone.
    await google('firestore', 'POST', `projects/${projectId}/${DATABASE}/documents/team?documentId=${uid}`, { fields });
  }
  if (!there || there.login === 'none') {
    await google('login', 'POST', `projects/${projectId}/accounts`, { localId: uid, email, displayName: wanted.name, password: `aA1-${randomBytes(32).toString('base64url')}` });
  }
  // The same request as "Forgot your password?" in the admin.
  await google('visitor', 'POST', `accounts:sendOobCode?key=${encodeURIComponent(apiKey)}`, { requestType: 'PASSWORD_RESET', email });
}
