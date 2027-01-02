/**
 * Talks to Google as the developer, with the login of the Firebase command line.
 *
 * There is no service account key. The token stays in the memory of this command: it is never
 * printed or stored here, and it only goes to the addresses of Google in `API`.
 */
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { setTimeout as wait } from 'node:timers/promises';

const load = createRequire(import.meta.url);
/** Parts inside firebase-tools. They can change with a new version, and `scripts/setup/test/setup.test.ts` uses them for real. */
const tools = {
  auth: load('firebase-tools/lib/auth') as {
    getGlobalDefaultAccount(): Account | undefined;
    getAllAccounts(): Account[];
    getAccessToken(refreshToken: string, scopes: string[]): Promise<{ access_token?: string }>;
  },
  api: load('firebase-tools/lib/api') as Record<string, () => string>,
};
const SCOPES = ['https://www.googleapis.com/auth/cloud-platform'];

interface Account {
  user: { email: string };
  tokens: { refresh_token?: string };
}

/** The same addresses as the Firebase command line uses. */
const API = {
  projects: () => `${tools.api.resourceManagerOrigin!()}/v1`,
  services: () => `${tools.api.serviceUsageOrigin!()}/v1`,
  firebase: () => `${tools.api.firebaseApiOrigin!()}/v1beta1`,
  firestore: () => `${tools.api.firestoreOrigin!()}/v1`,
  rules: () => `${tools.api.rulesOrigin!()}/v1`,
  hosting: () => `${tools.api.hostingApiOrigin!()}/v1beta1`,
  login: () => `${tools.api.identityOrigin!()}/v1`,
  /** The same, but asked like a visitor does: without our token. */
  visitor: () => `${tools.api.identityOrigin!()}/v1`,
  loginSettings: () => `${tools.api.identityOrigin!()}/admin/v2`,
};
export type Service = keyof typeof API;

/** An answer of Google that isn't what we asked for. */
export class Refused extends Error {
  readonly status: number;
  /** Such as SERVICE_DISABLED. */
  readonly reasons: readonly string[];
  constructor(status: number, body: unknown) {
    const error = (body as { error?: { message?: string; status?: string; details?: { reason?: string; detail?: string }[] } } | null)?.error;
    super(error?.message ?? `Google answered with ${status}.`);
    this.status = status;
    this.reasons = [error?.status, error?.message, ...(error?.details ?? []).flatMap(({ reason, detail }) => [reason, detail])].filter((one) => typeof one === 'string');
  }
  says(text: string): boolean {
    return this.reasons.some((one) => one.includes(text));
  }
}

/** One request. A path starts without "/", such as `projects/kade-cycles`. */
export type Google = (service: Service, method: 'GET' | 'POST' | 'PATCH', path: string, body?: object) => Promise<any>;

/** Who is logged in on this computer, or null. */
export const loggedIn = (): string | null => tools.auth.getGlobalDefaultAccount()?.user.email ?? null;
export const hasLogin = (email: string): boolean => tools.auth.getAllAccounts().some(({ user }) => user.email === email);

export const googleAs = (email: string, project: string): Google => async (service, method, path, body) => {
  const refresh = tools.auth.getAllAccounts().find(({ user }) => user.email === email)?.tokens.refresh_token;
  const token = refresh && (await tools.auth.getAccessToken(refresh, SCOPES)).access_token;
  // With a login that has ended, firebase-tools gives the long-lived token back. Never send that one.
  if (!token || token === refresh) throw new Error('Your Google login has ended. Run "npx firebase login --reauth" in the folder of Lampion, and try again.');
  const answer = await fetch(`${API[service]()}/${path}`, {
    method,
    redirect: 'error',
    signal: AbortSignal.timeout(60_000),
    headers: {
      ...(service === 'visitor' ? {} : { Authorization: `Bearer ${token}` }),
      'Content-Type': 'application/json',
      // These two want to know which project asks.
      ...(service.startsWith('login') || service === 'services' ? { 'x-goog-user-project': project } : {}),
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  const result: unknown = await answer.json().catch(() => null);
  if (!answer.ok) throw new Refused(answer.status, result);
  return result;
};

const MAXIMUM = 5 * 60_000;
/** Waits a little longer each time. False when it has taken too long. */
function patience(): () => Promise<boolean> {
  const start = Date.now();
  let pause = 100;
  return async () => {
    if (Date.now() - start > MAXIMUM) return false;
    await wait(pause);
    pause = Math.min(pause * 1.6, 5000);
    return true;
  };
}

/** Waits until Google has finished something that takes a while. */
export async function finished(google: Google, service: Service, operation: { name?: string; done?: boolean; error?: object }): Promise<void> {
  const waited = patience();
  while (!operation.done) {
    if (!(await waited())) throw new Error('Google needs more time than usual. Wait a few minutes.');
    operation = await google(service, 'GET', operation.name!);
  }
  if (operation.error) throw new Refused(400, { error: operation.error });
}

/** Tries again while a part that was just switched on isn't ready yet. */
export async function patiently<T>(what: () => Promise<T>, notReady: (error: Refused) => boolean = (error) => error.says('SERVICE_DISABLED')): Promise<T> {
  const waited = patience();
  for (;;) {
    try {
      return await what();
    } catch (error) {
      if (!(error instanceof Refused) || !notReady(error) || !(await waited())) throw error;
    }
  }
}

/** Without other ways to log in, so it can only be the account that the plan shows. */
export function cleanEnvironment(): NodeJS.ProcessEnv {
  const { GOOGLE_APPLICATION_CREDENTIALS: _key, FIREBASE_TOKEN: _token, GOOGLE_CLOUD_QUOTA_PROJECT: _quota, ...rest } = process.env;
  return rest;
}

/** Runs the Firebase command line itself. */
export type Firebase = (options: string[], folder: string) => Promise<void>;
const firebase = (options: string[], folder: string, show: boolean): Promise<void> =>
  new Promise((resolve, reject) => {
    // Without npx or a shell, so it is the same on Windows.
    const child = spawn(process.execPath, [load.resolve('firebase-tools/lib/bin/firebase.js'), ...options], { cwd: folder, env: cleanEnvironment(), stdio: show ? 'inherit' : ['ignore', 'pipe', 'pipe'] });
    let said = '';
    child.stdout?.on('data', (text) => (said += text));
    child.stderr?.on('data', (text) => (said += text));
    child.on('error', reject);
    child.on('exit', (code) => (code === 0 ? resolve() : reject(new Error(`"firebase ${options[0]}" didn't work.${said ? `\n\n${said.trim()}` : ''}`))));
  });
export const firebaseAs = (email: string, project: string): Firebase => (options, folder) =>
  firebase([...options, '--project', project, '--account', email, '--non-interactive'], folder, false);
export const logIn = (folder: string): Promise<void> => firebase(['login', '--interactive'], folder, true);
