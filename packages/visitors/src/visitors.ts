/**
 * Signing up and logging in on the website, in the browser of the visitor. Firebase does the login
 * itself: passwords, emails and proof of who someone is. What a visitor may see is decided by the
 * security rules. This only tells them where they stand.
 */
import { askLoginEmail, COLLECTIONS, emailDocuments } from '@lampion-cms/core';
import { FirebaseError, getApps, initializeApp } from 'firebase/app';
import {
  browserLocalPersistence,
  connectAuthEmulator,
  createUserWithEmailAndPassword,
  deleteUser,
  EmailAuthProvider,
  initializeAuth,
  onAuthStateChanged,
  reauthenticateWithCredential,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signOut,
  updateProfile,
  type ActionCodeSettings,
  type Auth,
  type User,
} from 'firebase/auth';
import { connectFirestoreEmulator, deleteDoc, doc, getDoc, getFirestore, serverTimestamp, setDoc, writeBatch, type Firestore } from 'firebase/firestore/lite';

/** How this website lets people in. An owner chooses it in the admin. */
export type SignUp = 'closed' | 'approval' | 'open';

export type Status =
  /** They still have to open the link in the email. */
  | 'unconfirmed'
  /** An owner hasn't decided yet. */
  | 'waiting'
  | 'member'
  /** An owner said no, or switched off their access. */
  | 'refused'
  /** They have a login, but this website takes no new members. */
  | 'closed';

export interface Visitor {
  email: string;
  name: string;
  status: Status;
}

export type ProblemCode =
  | 'offline'
  | 'tooMany'
  /** The address and password don't belong together. */
  | 'wrong'
  | 'badEmail'
  | 'weak'
  | 'hasLogin'
  /** This login is for the admin. */
  | 'team'
  | 'closed'
  | 'other';
/** Why something didn't work. `code` is also a name in the texts. */
export class Problem extends Error {
  readonly code: ProblemCode;
  constructor(code: ProblemCode, cause?: unknown) {
    super(`Lampion: ${code}`, { cause });
    this.code = code;
  }
}

export interface Connection {
  /** From the Firebase console: Project settings, Your apps. None of this is secret. */
  firebase: { projectId: string; apiKey: string };
  /** The website has the plug-in for emails: `config.plugins.email`. Then it tries its own emails first. */
  ownEmails?: boolean;
  /** Only for trying Lampion on your own computer, with Firebase's test version. */
  local?: { host: string; authPort: number; firestorePort: number } | undefined;
}

export interface Visitors {
  /** Tells who is logged in, now and after every change. Null: nobody. Gives back how to stop. */
  watch(use: (visitor: Visitor | null) => void): () => void;
  /** Looks again, such as after someone opened the link in the email. */
  refresh(): Promise<void>;
  signUpIs(): Promise<SignUp>;
  /** `page` is where the link in the email brings them back. */
  signUp(who: { email: string; password: string; name: string }, page: string): Promise<void>;
  logIn(email: string, password: string): Promise<void>;
  logOut(): Promise<void>;
  /** Sends the link again. */
  confirm(page: string): Promise<void>;
  /** Sends a link to choose a new password. Never tells whether the address has a login. */
  forgot(email: string, page: string): Promise<void>;
  /** Deletes what is stored about them, and their login. Firebase wants the password again. */
  deleteAccount(password: string): Promise<void>;
  /** Proof of who is logged in, for `forMember`. Null when nobody is. */
  token(): Promise<string | null>;
  /** For the emails that Firebase sends. */
  speak(language: string): void;
}

/** Firebase itself allows 6, which is easy to guess. */
export const MIN_PASSWORD = 12;

const all = new Map<string, Visitors>();
/** The same one every time, because a page can have several parts that need it. */
export function connectVisitors(connection: Connection): Visitors {
  const { projectId } = connection.firebase;
  const known = all.get(projectId) ?? connect(connection);
  all.set(projectId, known);
  return known;
}

function connect({ firebase, local, ownEmails = false }: Connection): Visitors {
  // A name of its own, so it doesn't get in the way when the website uses Firebase itself.
  const name = `lampion-${firebase.projectId}`;
  const app = getApps().find((one) => one.name === name) ?? initializeApp(firebase, name);
  const auth = initializeAuth(app, { persistence: browserLocalPersistence });
  const db = getFirestore(app);
  if (local) {
    connectAuthEmulator(auth, `http://${local.host}:${local.authPort}`, { disableWarnings: true });
    connectFirestoreEmulator(db, local.host, local.firestorePort);
  }
  return visitorsWith(auth, db, ownEmails);
}

export function visitorsWith(auth: Auth, db: Firestore, ownEmails = false): Visitors {
  const listeners = new Set<(visitor: Visitor | null) => void>();
  /** `undefined` means: not known yet. */
  let now: Visitor | null | undefined;
  /** Goes up with every change, so a slow answer about someone who left is ignored. */
  let turn = 0;
  let isStarted = false;
  /** While someone signs up, the record comes after their name. */
  let isBusy = false;

  const tell = (visitor: Visitor | null) => {
    now = visitor;
    for (const listener of listeners) listener(visitor);
  };
  const look = async (user: User | null): Promise<void> => {
    const mine = ++turn;
    const visitor = user && (await visitorOf(auth, db, user));
    if (mine === turn) tell(visitor);
  };
  const start = () => {
    isStarted = true;
    onAuthStateChanged(auth, (user) => {
      if (isBusy) return;
      // Without an answer nobody gets in, and the visitor can try again.
      void look(user).catch(() => tell(null));
    });
  };
  /** False when Firebase has to send its standard email. */
  const sendOwn = async (request: Parameters<typeof askLoginEmail>[0]): Promise<boolean> =>
    ownEmails &&
    (await askLoginEmail(request, (place, asked) => {
      const batch = writeBatch(db);
      for (const [name, { id, data }] of Object.entries(emailDocuments(place, asked))) batch.set(doc(db, name, id), { ...data, createdAt: serverTimestamp() });
      return batch.commit();
    }));
  const language = () => auth.languageCode ?? 'en';
  const userOf = (): User => {
    if (auth.currentUser === null) throw new Problem('wrong');
    return auth.currentUser;
  };

  return {
    watch(use) {
      listeners.add(use);
      if (now !== undefined) use(now);
      if (!isStarted) start();
      return () => listeners.delete(use);
    },

    refresh: () =>
      explained(async () => {
        const user = auth.currentUser;
        if (user && !user.emailVerified) {
          await user.reload();
          // The security rules read this from the login itself, so that has to be renewed.
          if (user.emailVerified) await user.getIdToken(true);
        }
        await look(user);
      }),

    signUpIs: () => explained(() => signUpOf(db)),

    signUp: ({ email, password, name }, page) =>
      explained(async () => {
        if (password.length < MIN_PASSWORD) throw new Problem('weak');
        if ((await signUpOf(db)) === 'closed') throw new Problem('closed');
        isBusy = true;
        try {
          const { user } = await createUserWithEmailAndPassword(auth, email.trim(), password);
          // Firebase keeps it until the address is confirmed. Before that, nothing goes in the database.
          await updateProfile(user, { displayName: name.trim().slice(0, 100) });
          // The next screen has a button to send the email again.
          if (!(await sendOwn({ kind: 'confirm', uid: user.uid, language: language(), page }))) {
            await send((back) => sendEmailVerification(user, back), page).catch(() => {});
          }
        } finally {
          isBusy = false;
        }
        await look(auth.currentUser);
      }),

    logIn: (email, password) =>
      explained(async () => {
        isBusy = true;
        try {
          const { user } = await signInWithEmailAndPassword(auth, email.trim(), password);
          await look(user);
        } finally {
          isBusy = false;
        }
      }),

    logOut: () => explained(() => signOut(auth)),
    confirm: (page) => explained(() => send((back) => sendEmailVerification(userOf(), back), page)),

    forgot: (email, page) =>
      explained(async () => {
        if (await sendOwn({ kind: 'password', email: email.trim(), language: language(), page })) return;
        await send((back) => sendPasswordResetEmail(auth, email.trim(), back), page).catch((error: unknown) => {
          if (!/user-(not-found|disabled)/.test(codeOf(error))) throw error;
        });
      }),

    deleteAccount: (password) =>
      explained(async () => {
        const user = userOf();
        await reauthenticateWithCredential(user, EmailAuthProvider.credential(user.email ?? '', password));
        // First the record: without the login, nobody but an owner could delete it.
        const place = doc(db, COLLECTIONS.visitors, user.uid);
        if ((await getDoc(place)).exists()) await deleteDoc(place);
        await deleteUser(user);
      }),

    async token() {
      await auth.authStateReady();
      return (await auth.currentUser?.getIdToken()) ?? null;
    },

    speak(language) {
      auth.languageCode = language;
    },
  };
}

async function signUpOf(db: Firestore): Promise<SignUp> {
  const stored: unknown = (await getDoc(doc(db, COLLECTIONS.settings, 'visitors'))).data()?.signup;
  return stored === 'approval' || stored === 'open' ? stored : 'closed';
}

/** Where someone stands. Makes their record as soon as their address is confirmed. */
async function visitorOf(auth: Auth, db: Firestore, user: User): Promise<Visitor> {
  // Every script on a website can use the login of who is logged in there. For someone on the team
  // that would open the admin too, so that login never stays here.
  if ((await getDoc(doc(db, COLLECTIONS.team, user.uid))).exists()) {
    await signOut(auth);
    throw new Problem('team');
  }
  const who = { email: user.email ?? '', name: user.displayName ?? '' };
  const place = doc(db, COLLECTIONS.visitors, user.uid);
  const stored = (await getDoc(place)).data();
  if (stored) return { ...who, name: String(stored.name ?? ''), status: statusOf(stored) };
  if (!user.emailVerified) return { ...who, status: 'unconfirmed' };

  const signUp = await signUpOf(db);
  if (signUp === 'closed') return { ...who, status: 'closed' };
  const audiences = signUp === 'open' ? { members: true } : {};
  try {
    await setDoc(place, { email: who.email.toLowerCase(), name: who.name, audiences, blocked: false, createdAt: serverTimestamp() });
  } catch (error) {
    // The rules refuse an address that an owner blocked before.
    if (codeOf(error) === 'permission-denied') return { ...who, status: 'refused' };
    throw error;
  }
  return { ...who, status: statusOf({ audiences, blocked: false }) };
}

/** Only for what the page says. The security rules look at the same, and decide. */
export function statusOf({ audiences, blocked }: Record<string, unknown>): Status {
  if (blocked === true) return 'refused';
  const pass = (audiences as Record<string, unknown> | undefined)?.members;
  const until = (pass as { toMillis?: () => number } | undefined)?.toMillis?.();
  return pass === true || (until !== undefined && until > Date.now()) ? 'member' : 'waiting';
}

/** Brings them back to the website after the email. Firebase only does that for a domain it knows. */
async function send(how: (back?: ActionCodeSettings) => Promise<void>, page: string): Promise<void> {
  try {
    await how({ url: page });
  } catch (error) {
    if (!/continue-uri/.test(codeOf(error))) throw error;
    console.warn('Lampion: add this domain in the Firebase console, under Authentication, Settings, Authorized domains.');
    await how();
  }
}

const codeOf = (error: unknown): string => (error instanceof FirebaseError ? error.code : '');

async function explained<T>(what: () => Promise<T>): Promise<T> {
  try {
    return await what();
  } catch (error) {
    throw error instanceof Problem ? error : new Problem(problemOf(codeOf(error)), error);
  }
}
/** Never says whether an address has a login, except when signing up: Firebase can't hide it there. */
export function problemOf(code: string): ProblemCode {
  if (/network-request-failed|unavailable/.test(code)) return 'offline';
  if (/too-many-requests|quota-exceeded|resource-exhausted/.test(code)) return 'tooMany';
  if (/email-already-in-use/.test(code)) return 'hasLogin';
  if (/weak-password|password-does-not-meet/.test(code)) return 'weak';
  if (/invalid-email|missing-email/.test(code)) return 'badEmail';
  if (/invalid-(login-)?credential|wrong-password|user-not-found|user-disabled|missing-password/.test(code)) return 'wrong';
  return 'other';
}
