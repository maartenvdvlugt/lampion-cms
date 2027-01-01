/** Emails in the words of the website. The plug-in sends them: see packages/plugins. No screens in here. */
import {
  askLoginEmail, COLLECTIONS, emailDocuments, MAX_RECIPIENTS, PLUGIN_PROBLEMS, templateId,
  type Config, type EmailName, type EmailPlace, type EmailRequest, type EmailWords, type PluginProblem,
} from '@lampion-cms/core';
import { FirebaseError } from 'firebase/app';
import { sendEmailVerification, sendPasswordResetEmail, type Auth, type User } from 'firebase/auth';
import { collection, deleteDoc, doc, onSnapshot, serverTimestamp, setDoc, writeBatch, type Firestore } from 'firebase/firestore';
import { newCode } from './team.ts';

// ---------- For someone who logs in ----------

const store = (db: Firestore) => (place: EmailPlace, request: EmailRequest) => {
  const batch = writeBatch(db);
  for (const [name, { id, data }] of Object.entries(emailDocuments(place, request))) batch.set(doc(db, name, id), { ...data, createdAt: serverTimestamp() });
  return batch.commit();
};
const here = () => location.href.replace(/#.*$/, '');

/** Sends a link for a new password. Says nothing about whether the address has a login. */
export async function forgotPassword(auth: Auth, db: Firestore, config: Config, email: string, language: string): Promise<void> {
  if (config.plugins?.email && (await askLoginEmail({ kind: 'password', email, language, page: here() }, store(db)))) return;
  await sendPasswordResetEmail(auth, email);
}

/** The link in the email comes back to the invitation. Also when it is opened on another phone or computer. */
export async function askToConfirm(user: User, db: Firestore, config: Config, language: string): Promise<void> {
  if (config.plugins?.email && (await askLoginEmail({ kind: 'confirm', uid: user.uid, language, page: location.href }, store(db)))) return;
  try {
    await sendEmailVerification(user, { url: location.href });
  } catch (error) {
    // The developer forgot to add the address of the admin in Firebase. The email works without it too.
    if (!(error instanceof FirebaseError) || !/continue-ur[il]/.test(error.code)) throw error;
    await sendEmailVerification(user);
  }
}

// ---------- For owners ----------

export interface EmailSettings {
  /** The people who get an email for each message. */
  messagesTo: string[];
  /** Our own words instead of Firebase's standard emails. */
  own: boolean;
}
export const watchEmailSettings = (db: Firestore, use: (settings: EmailSettings) => void): (() => void) =>
  onSnapshot(
    doc(db, COLLECTIONS.settings, 'emails'),
    { includeMetadataChanges: true },
    (found) => {
      // Without a connection Firebase answers "nothing there", which isn't true.
      if (!found.exists() && found.metadata.fromCache) return;
      const { messagesTo, own } = found.data() ?? {};
      use({ messagesTo: Array.isArray(messagesTo) ? messagesTo.filter((uid) => typeof uid === 'string') : [], own: own === true });
    },
    () => {},
  );
export const saveEmailSettings = (db: Firestore, { messagesTo, own }: Partial<EmailSettings>): Promise<void> =>
  setDoc(
    doc(db, COLLECTIONS.settings, 'emails'),
    { ...(messagesTo && { messagesTo: messagesTo.slice(0, MAX_RECIPIENTS) }), ...(own !== undefined && { own }) },
    { merge: true },
  );

/** What owners wrote, by the name of the document: "password_nl". Read it with `parseWords`. */
export const watchWords = (db: Firestore, use: (own: Record<string, unknown>) => void): (() => void) =>
  onSnapshot(
    collection(db, COLLECTIONS.templates),
    { includeMetadataChanges: true },
    (found) => {
      if (found.empty && found.metadata.fromCache) return;
      use(Object.fromEntries(found.docs.map((one) => [one.id, one.data()])));
    },
    () => {},
  );
export const saveWords = (db: Firestore, uid: string, name: EmailName, language: string, words: EmailWords): Promise<void> =>
  setDoc(doc(db, COLLECTIONS.templates, templateId(name, language)), { ...words, updatedAt: serverTimestamp(), updatedBy: uid });
/** Then the standard words are back. */
export const forgetWords = (db: Firestore, name: EmailName, language: string): Promise<void> =>
  deleteDoc(doc(db, COLLECTIONS.templates, templateId(name, language)));

/** How long the plug-in may take. The first time after a while it has to start up. */
const PATIENCE = 60_000;
/** Asks for an invitation or a test, and waits for what happened. Null is good. */
export async function sendEmail(
  db: Firestore,
  request: Extract<EmailRequest, { kind: 'invite' | 'test' }>,
): Promise<PluginProblem | null> {
  const place = doc(db, COLLECTIONS.emails, newCode());
  await setDoc(place, { ...request, createdAt: serverTimestamp() });
  return new Promise((resolve) => {
    const end = (answer: PluginProblem | null) => {
      clearTimeout(timer);
      stop();
      resolve(answer);
    };
    const timer = setTimeout(() => end('unavailable'), PATIENCE);
    const stop = onSnapshot(place, (found) => {
      const problem: unknown = found.data()?.problem;
      if (problem === null) end(null);
      else if (problem !== undefined) end(PLUGIN_PROBLEMS.find((one) => one === problem) ?? 'unavailable');
    }, () => end('unavailable'));
  });
}
