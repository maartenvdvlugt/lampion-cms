/** The functions themselves, started by Firebase's test version in the way Google does. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { setTimeout } from 'node:timers/promises';
import { initializeApp } from 'firebase-admin/app';
import { getFirestore, Timestamp, type Firestore } from 'firebase-admin/firestore';

// @ts-ignore It is made right before the test.
import { lampion } from '../../examples/bike-shop/plugins/dist/index.js';

const db = getFirestore(initializeApp({ projectId: 'demo-lampion' }, 'functions'));
/** Waits until a plug-in wrote something about itself, later than `since`. */
export async function answerOf(from: Firestore, plugin: string, since: number): Promise<Record<string, unknown>> {
  for (let tries = 0; tries < 100; tries++) {
    const found = (await from.doc(`plugins/${plugin}`).get()).data();
    if (found && Math.max(...[found.workedAt, found.failedAt].map((time: Timestamp | undefined) => time?.toMillis() ?? 0)) >= since) return found;
    await setTimeout(200);
  }
  throw new Error(`The plug-in "${plugin}" doesn't answer.`);
}

test('plug-ins: an owner asks, and the function answers', async () => {
  const since = Date.now();
  await db.doc('settings/rebuild').set({ askedAt: Timestamp.now() });
  // There is no secret in a test.
  assert.equal((await answerOf(db, 'rebuild', since)).problem, 'no-key');
});

interface Endpoint {
  region: string[];
  maxInstances: number;
  secretEnvironmentVariables?: { key: string }[];
  eventTrigger?: object;
}
test('plug-ins: no function can be called from the internet, and each has only its own secret', () => {
  const found = Object.fromEntries(
    Object.entries(lampion as Record<string, { __endpoint: Endpoint }>).map(([name, { __endpoint: one }]) => {
      assert.ok(one.eventTrigger && !('httpsTrigger' in one) && !('callableTrigger' in one), name);
      assert.ok(one.maxInstances <= 3, name);
      assert.deepEqual(one.region, ['europe-west1']);
      return [name, one.secretEnvironmentVariables?.map(({ key }) => key) ?? []];
    }),
  );
  assert.deepEqual(found, {
    rebuildAfterPublishing: ['LAMPION_REBUILD_ADDRESS'],
    rebuildAfterSorting: ['LAMPION_REBUILD_ADDRESS'],
    rebuildNow: ['LAMPION_REBUILD_ADDRESS'],
    emailForMessage: ['LAMPION_EMAIL_KEY'],
    emailInOwnWords: ['LAMPION_EMAIL_KEY'],
    emailTest: ['LAMPION_EMAIL_KEY'],
  });
});
