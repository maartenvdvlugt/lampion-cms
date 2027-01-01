/**
 * What every plug-in needs. Server functions go around the security rules, so three things hold
 * for all of them:
 *
 * - They only start when something changes in the database, and never from an address on the
 *   internet. So the security rules decide who can set them to work.
 * - They only talk to the service that the developer chose, at an address that is in this code.
 * - They never write a key, an address or what someone typed to the log.
 */
import { COLLECTIONS, type Config, type PluginProblem } from '@lampion-cms/core';
import { FieldValue, type Firestore } from 'firebase-admin/firestore';

export interface Work {
  config: Config;
  db: Firestore;
  /** The secret of this plug-in, or an empty text when it isn't there. */
  key: string;
  fetch: typeof fetch;
  wait: (ms: number) => Promise<void>;
}

/** Something that an owner can read about in the admin. */
export class PluginError extends Error {
  readonly problem: PluginProblem;
  constructor(problem: PluginProblem, why: string) {
    super(`Lampion: ${why}`);
    this.problem = problem;
  }
}

export interface Request {
  address: string;
  headers?: Record<string, string>;
  body: unknown;
}

const TRIES = 3;
/** Sends something to a service. Tries again when the service is busy, and explains when it fails. */
export async function post({ fetch, wait }: Pick<Work, 'fetch' | 'wait'>, { address, headers, body }: Request): Promise<Response> {
  for (let tries = 1; ; tries++) {
    const answer = await fetch(address, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...headers },
      body: JSON.stringify(body),
      // The key may not travel on to another address.
      redirect: 'error',
      signal: AbortSignal.timeout(10_000),
    }).catch(() => null);
    if (answer?.ok) return answer;
    const status = answer?.status ?? 0;
    const isBusy = status === 0 || status === 409 || status === 429 || status >= 500;
    if (!isBusy) throw new PluginError('refused', `the service answered ${status}.`);
    if (tries === TRIES) throw new PluginError('unavailable', status === 0 ? 'the service gave no answer.' : `the service answered ${status}.`);
    await wait(tries * 2_000);
  }
}

/** Does something, and writes down for the owner whether it worked. */
export async function report({ db }: Pick<Work, 'db'>, plugin: string, act: () => Promise<void>): Promise<boolean> {
  const place = db.collection(COLLECTIONS.plugins).doc(plugin);
  try {
    await act();
    await place.set({ problem: null, workedAt: FieldValue.serverTimestamp() }, { merge: true });
    return true;
  } catch (error) {
    if (!(error instanceof PluginError)) throw error;
    console.error(error.message);
    await place.set({ problem: error.problem, failedAt: FieldValue.serverTimestamp() }, { merge: true });
    return false;
  }
}
