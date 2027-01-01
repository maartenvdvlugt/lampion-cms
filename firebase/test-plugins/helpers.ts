/** The server functions against Firebase's test version, with services that only exist in the test. */
import { setTimeout } from 'node:timers/promises';
import { initializeApp } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import bikeShop from '../../examples/bike-shop/lampion.config.ts';
import type { Work } from '../../packages/plugins/src/work.ts';

/** Another project than the one where the functions themselves run, so they don't react to these tests. */
export const app = initializeApp({ projectId: 'demo-plugins' }, 'plugins');
export const db = getFirestore(app);

export async function empty(): Promise<void> {
  await fetch(`http://${process.env.FIRESTORE_EMULATOR_HOST}/emulator/v1/projects/demo-plugins/databases/(default)/documents`, { method: 'DELETE' });
}

export interface Sent {
  address: string;
  headers: Record<string, string>;
  body: Record<string, unknown>;
}
/** A service that gives these answers, one after the other, and the last one for the rest. Zero: no answer. */
export function service(...answers: number[]): { sent: Sent[]; fetch: typeof fetch } {
  const sent: Sent[] = [];
  return {
    sent,
    fetch: async (address, options) => {
      sent.push({ address: String(address), headers: options?.headers as Record<string, string>, body: JSON.parse(String(options?.body)) });
      const status = answers.length > 1 ? answers.shift()! : (answers[0] ?? 202);
      if (status === 0) throw new TypeError('fetch failed');
      return new Response(null, { status });
    },
  };
}

export const workWith = (more: Partial<Work>): Work => ({
  config: bikeShop,
  db,
  key: '',
  fetch: service().fetch,
  // A minute becomes 60 milliseconds.
  wait: (ms) => setTimeout(ms / 1000),
  ...more,
});
export const read = async (path: string) => (await db.doc(path).get()).data();
