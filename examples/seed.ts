/** Fills Firebase's test version with the example website and two people who can log in. */
import { COLLECTIONS, newDraft, publication, type Config } from '@lampion-cms/core';
import { deleteApp, initializeApp } from 'firebase/app';
import { connectFirestoreEmulator, doc, getFirestore, serverTimestamp, writeBatch } from 'firebase/firestore';
import { content } from './bike-shop/content.ts';
import bikeShop from './bike-shop/lampion.config.ts';
import { DEMO, LOCAL } from './local.ts';

export const PASSWORD = 'lampion-demo';
export const PEOPLE = {
  noor: { email: 'noor@example.com', name: 'Noor', role: 'owner' },
  daan: { email: 'daan@example.com', name: 'Daan', role: 'editor' },
};

export async function seed(): Promise<void> {
  const config: Config = bikeShop;
  for (const [uid, { email }] of Object.entries(PEOPLE)) await addLogin(uid, email);

  const app = initializeApp(DEMO, 'seed');
  const db = getFirestore(app);
  // "owner" skips the security rules. Only the test version of Firebase accepts it.
  connectFirestoreEmulator(db, LOCAL.host, LOCAL.firestorePort, { mockUserToken: 'owner' });
  const batch = writeBatch(db);
  for (const [uid, person] of Object.entries(PEOPLE)) batch.set(doc(db, COLLECTIONS.team, uid), person);
  batch.set(doc(db, COLLECTIONS.settings, 'project'), { plan: 'spark', uploads: false });
  for (const [name, changes] of Object.entries(content)) {
    const by = { uid: 'noor', now: serverTimestamp() as unknown };
    const draft = newDraft(config, name, by, changes);
    const ids = { item: name, version: `first-version-of-${name}` };
    const { published, version } = publication(draft, null, ids, by);
    batch.set(doc(db, COLLECTIONS.drafts, name), draft);
    batch.set(doc(db, COLLECTIONS.published, name), published);
    batch.set(doc(db, COLLECTIONS.versions, ids.version), version);
  }
  await batch.commit();
  await deleteApp(app);
}

async function addLogin(localId: string, email: string): Promise<void> {
  const accounts = `http://${LOCAL.host}:${LOCAL.authPort}/identitytoolkit.googleapis.com/v1/projects/${DEMO.projectId}/accounts`;
  const answer = await fetch(accounts, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: 'Bearer owner' },
    body: JSON.stringify({ localId, email, password: PASSWORD, emailVerified: true }),
  });
  if (!answer.ok) throw new Error(`Adding ${email} failed: ${await answer.text()}`);
}
