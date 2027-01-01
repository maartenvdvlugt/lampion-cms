/** Fills Firebase's test version with the example website and the people who can log in. */
import { COLLECTIONS, newDraft, publication, sectionOf, withTranslation, type Changes, type Config } from '@lampion-cms/core';
import { deleteApp, initializeApp } from 'firebase/app';
import { connectFirestoreEmulator, doc, getFirestore, serverTimestamp, writeBatch } from 'firebase/firestore';
import { content, dutch, items, orders } from './bike-shop/content.ts';
import bikeShop from './bike-shop/lampion.config.ts';
import { DEMO, LOCAL } from './local.ts';

export const PASSWORD = 'lampion-demo';
export const PEOPLE = {
  noor: { email: 'noor@example.com', name: 'Noor', role: 'owner' },
  daan: { email: 'daan@example.com', name: 'Daan', role: 'editor' },
};

/** People who log in on the website. */
export const VISITORS = {
  mila: { email: 'mila@example.com', name: 'Mila', audiences: { members: true } },
  sem: { email: 'sem@example.com', name: 'Sem', audiences: {} },
};

export async function seed(): Promise<void> {
  const config: Config = bikeShop;
  for (const [uid, { email }] of Object.entries({ ...PEOPLE, ...VISITORS })) await addLogin(uid, email);

  const app = initializeApp(DEMO, 'seed');
  const db = getFirestore(app);
  // "owner" skips the security rules. Only the test version of Firebase accepts it.
  connectFirestoreEmulator(db, LOCAL.host, LOCAL.firestorePort, { mockUserToken: 'owner' });
  const batch = writeBatch(db);
  for (const [uid, person] of Object.entries(PEOPLE)) batch.set(doc(db, COLLECTIONS.team, uid), person);
  for (const [uid, visitor] of Object.entries(VISITORS)) {
    batch.set(doc(db, COLLECTIONS.visitors, uid), { ...visitor, blocked: false, createdAt: serverTimestamp() });
  }
  batch.set(doc(db, COLLECTIONS.settings, 'visitors'), { signup: 'approval' });
  batch.set(doc(db, COLLECTIONS.settings, 'project'), { plan: 'spark', uploads: false });
  batch.set(doc(db, COLLECTIONS.settings, 'forms'), { open: true, keepDays: 90 });
  batch.set(doc(db, COLLECTIONS.messages, 'example'), {
    form: 'contact',
    language: 'en',
    fields: JSON.stringify({
      name: 'Ilse de Wit',
      email: 'ilse@example.com',
      topic: 'bike',
      message: 'Is the red city bike still for sale? I’d like to try it on Friday.',
    }),
    createdAt: serverTimestamp(),
    read: false,
  });
  const by = { uid: 'noor', now: serverTimestamp() as unknown };
  const add = (type: string, id: string, changes: Changes, isPublished: boolean) => {
    const first = newDraft(config, type, by, changes);
    const inDutch = dutch[id];
    const translations = inDutch ? withTranslation(config, config.types[type]!, first, 'nl', inDutch) : {};
    const draft = { ...first, translations };
    batch.set(doc(db, COLLECTIONS.drafts, id), draft);
    if (!isPublished) return;
    const ids = { item: id, version: `first-version-of-${id}` };
    const { published, version } = publication(draft, null, ids, by);
    batch.set(doc(db, COLLECTIONS.published, id), published);
    batch.set(doc(db, COLLECTIONS.versions, ids.version), version);
  };
  for (const [name, changes] of Object.entries(content)) add(name, name, changes, true);
  for (const [type, list] of Object.entries(items)) {
    for (const { id, draft, ...changes } of list) add(type, id, changes, !draft);
  }
  for (const [type, ids] of Object.entries(orders)) {
    batch.set(doc(db, COLLECTIONS.orders, type), { section: sectionOf(type, config.types[type]!), ids });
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
