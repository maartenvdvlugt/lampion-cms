/** The plug-ins of this website. They are server functions, and this is how the admin talks to them: through the database. */
import { COLLECTIONS, MAX_RECIPIENTS, PLUGIN_PROBLEMS, type PluginProblem } from '@lampion-cms/core';
import { doc, onSnapshot, serverTimestamp, setDoc, type Firestore } from 'firebase/firestore';

/** What a plug-in wrote about itself. Null when it never did anything. */
export interface Health {
  problem: PluginProblem | null;
  /** When it last did its work, and when that last failed. */
  workedAt: unknown;
  failedAt: unknown;
}

export const watchHealth = (db: Firestore, plugin: 'rebuild' | 'email', use: (health: Health | null) => void): (() => void) =>
  onSnapshot(
    doc(db, COLLECTIONS.plugins, plugin),
    { includeMetadataChanges: true },
    (found) => {
      // Without a connection Firebase answers "nothing there", which isn't true.
      if (!found.exists() && found.metadata.fromCache) return;
      const data = found.data();
      use(data ? {
        problem: PLUGIN_PROBLEMS.find((one) => one === data.problem) ?? null,
        workedAt: data.workedAt ?? null,
        failedAt: data.failedAt ?? null,
      } : null);
    },
    () => {},
  );

const millis = (time: unknown): number => (time as { toMillis?(): number } | null)?.toMillis?.() ?? 0;
/** Changes each time the plug-in did something, so a screen knows that it answered. */
export const lastSign = (health: Health | null | undefined): number =>
  health ? Math.max(millis(health.workedAt), millis(health.failedAt)) : 0;

/** Builds the website again. Only owners can ask, see firestore.rules. */
export const askRebuild = (db: Firestore): Promise<void> =>
  setDoc(doc(db, COLLECTIONS.settings, 'rebuild'), { askedAt: serverTimestamp() });

/** Sends a test to the owner who asks. */
export const askTestEmail = (db: Firestore, uid: string): Promise<void> =>
  setDoc(doc(db, COLLECTIONS.settings, 'emailTest'), { askedAt: serverTimestamp(), by: uid });

/** The people who get an email for each message. */
export const watchRecipients = (db: Firestore, use: (uids: string[]) => void): (() => void) =>
  onSnapshot(
    doc(db, COLLECTIONS.settings, 'emails'),
    { includeMetadataChanges: true },
    (found) => {
      if (!found.exists() && found.metadata.fromCache) return;
      const stored: unknown = found.data()?.messagesTo;
      use(Array.isArray(stored) ? stored.filter((uid) => typeof uid === 'string') : []);
    },
    () => {},
  );
export const saveRecipients = (db: Firestore, uids: readonly string[]): Promise<void> =>
  setDoc(doc(db, COLLECTIONS.settings, 'emails'), { messagesTo: uids.slice(0, MAX_RECIPIENTS) });
