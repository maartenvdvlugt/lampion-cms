/**
 * Emails in the words of the website, instead of Firebase's standard ones.
 *
 * Someone asks for one with a document in `emails`. Anyone can do that for a new password, so a
 * request decides nothing: not what the email says, and not where the button goes outside the
 * website and the admin. Firebase itself makes the link, and it only goes to the address of the login.
 */
import { createHash } from 'node:crypto';
import {
  COLLECTIONS, EMAIL_COLOR, EMAILS, emailHtml, emailText, isPlainEmail, sameLanguage, templateId, wordsFor,
  languagesOf, type EmailLook, type EmailName, type PluginProblem,
} from '@lampion-cms/core';
import type { Auth } from 'firebase-admin/auth';
import { Timestamp, type DocumentReference } from 'firebase-admin/firestore';
import { send } from './email.ts';
import { takeTurn, type Limit } from './limits.ts';
import { personWith, TEST_LIMIT, type EmailWork } from './messages.ts';
import { PluginError, report } from './work.ts';

export interface OwnEmailWork extends EmailWork {
  auth: EmailWork['auth'] & Pick<Auth, 'getUserByEmail' | 'generatePasswordResetLink' | 'generateEmailVerificationLink'>;
}

/**
 * What strangers can cause. Firebase's standard emails take over when it is full. The rules already
 * say how many fit in an hour, and for one person. So what they accepted isn't refused here: whoever
 * asked doesn't hear that. Twice 30 in an hour, because the last ones of the hour before can come late.
 */
export const LOGIN_LIMIT: Limit = { hour: 60, day: 160, fullFrom: 100 };
export const INVITE_LIMIT: Limit = { hour: 20, day: 50, each: 3 };
/** How long Firebase's standard emails take over after something went wrong. */
const PAUSE = 3_600_000;
const KEEP = 24 * 3_600_000;

interface Ready {
  name: EmailName;
  to: string;
  link: string;
  language: string;
  counter: string;
  limit: Limit;
}

/** Sends what the request asks for. Gives back whether an email went out. */
export async function sendOwnEmail(work: OwnEmailWork, place: DocumentReference): Promise<boolean> {
  const { db } = work;
  // Only the first one gets what was asked. What someone typed is gone from the database right away.
  const asked = await db.runTransaction(async (transaction) => {
    const data = (await transaction.get(place)).data();
    if (!data || data.takenAt !== undefined) return null;
    transaction.set(place, { takenAt: Timestamp.now(), createdAt: data.createdAt ?? Timestamp.now(), ...(typeof data.uid === 'string' && { uid: data.uid }) });
    return data;
  });
  if (asked === null) return false;
  await forgetOld(work);

  const health = db.collection(COLLECTIONS.plugins).doc('email');
  const pause = (why: 'brokenUntil' | 'fullUntil', until: number) => health.set({ [why]: Timestamp.fromMillis(until) }, { merge: true });
  const settings = (await db.collection(COLLECTIONS.settings).doc('emails').get()).data();
  let ready: Ready | null = null;
  try {
    if (settings?.own === true || asked.kind === 'test') ready = await prepare(work, asked);
  } catch (error) {
    await report(work, 'email', () => Promise.reject(error));
    await pause('brokenUntil', Date.now() + PAUSE);
    await place.update({ problem: (error as PluginError).problem });
    return false;
  }
  const turn = ready && (await takeTurn(db, ready.counter, place.id, ready.limit, { person: ready.to }));
  if (!ready || !turn) {
    await place.update({ problem: 'refused' });
    return false;
  }
  let problem: PluginProblem | null = null;
  const isSent = await report(work, 'email', async () => {
    try {
      const look = await lookOf(work, ready);
      await send(work, { to: ready.to, subject: look.words.subject, text: emailText(look), html: emailHtml(look), key: keyOf(place.id) });
    } catch (error) {
      if (error instanceof PluginError) problem = error.problem;
      throw error;
    }
  });
  if (!isSent) await pause('brokenUntil', Date.now() + PAUSE);
  // Only what strangers cause can fill up. The rules then refuse, and Firebase's own email goes out.
  else if (ready.limit === LOGIN_LIMIT && turn.fullUntil !== null) await pause('fullUntil', turn.fullUntil);
  if (isSent && asked.kind === 'test') await health.update({ brokenUntil: null });
  await place.update({ problem });
  return isSent;
}

/** Never the same key for two requests, also when a name in `emails` comes back later. */
const keyOf = (id: string): string => createHash('sha256').update(`${id} ${Date.now()}`).digest('hex').slice(0, 40);

async function prepare(work: OwnEmailWork, asked: Record<string, unknown>): Promise<Ready | null> {
  const { auth, db, config, admin } = work;
  const language = isLanguage(asked.language) ? asked.language : config.site.language;
  const login = { language, counter: 'login-emails', limit: LOGIN_LIMIT };
  switch (asked.kind) {
    case 'password': {
      const email = typeof asked.email === 'string' && isPlainEmail(asked.email) ? asked.email : null;
      const user = email && (await auth.getUserByEmail(email).catch(() => null));
      // Nobody hears that there is no such login. The screen says the same for every address.
      if (!user || user.disabled || !user.email || !isPlainEmail(user.email)) return null;
      const link = await withPage(work, asked.page, (back) => auth.generatePasswordResetLink(user.email!, back));
      return { ...login, name: 'password', to: user.email, link };
    }
    case 'confirm': {
      const user = typeof asked.uid === 'string' ? await auth.getUser(asked.uid).catch(() => null) : null;
      if (!user || user.disabled || user.emailVerified || !user.email || !isPlainEmail(user.email)) return null;
      const link = await withPage(work, asked.page, (back) => auth.generateEmailVerificationLink(user.email!, back));
      return { ...login, name: 'confirm', to: user.email, link };
    }
    case 'invite': {
      // The rules say that only an owner can ask. This is for who was removed in between.
      if (!admin || !(await isOwner(work, asked.uid)) || typeof asked.code !== 'string' || !/^[A-Za-z0-9_-]{20,64}$/.test(asked.code)) return null;
      const invite = (await db.collection(COLLECTIONS.invites).doc(asked.code).get()).data();
      const until = invite?.expiresAt as unknown;
      if (!invite || !(until instanceof Timestamp) || until.toMillis() < Date.now() || typeof invite.email !== 'string' || !isPlainEmail(invite.email)) return null;
      const link = `${admin.split(/[#?]/)[0]!.replace(/\/$/, '')}/#/join/${asked.code}/${encodeURIComponent(invite.email)}`;
      return { name: 'invite', to: invite.email, link, language, counter: 'invite-emails', limit: INVITE_LIMIT };
    }
    case 'test': {
      const owner = await personWith(work, asked.uid, 'settings.manage');
      const name = EMAILS.find((one) => one === asked.name);
      if (!owner || !name) return null;
      // Nobody gets this link. It shows whether Firebase lets us make one.
      await withPage(work, undefined, (back) => auth.generatePasswordResetLink(owner.email, back));
      return { name, to: owner.email, link: config.site.url, language, counter: 'email-test', limit: TEST_LIMIT };
    }
    default:
      return null;
  }
}

function isLanguage(value: unknown): value is string {
  try {
    return typeof value === 'string' && value.length <= 35 && !value.includes('/') && Intl.getCanonicalLocales(value).length === 1;
  } catch {
    return false;
  }
}

const isOwner = async ({ db }: OwnEmailWork, uid: unknown): Promise<boolean> =>
  typeof uid === 'string' && /^[^/]{1,128}$/.test(uid) && (await db.collection(COLLECTIONS.team).doc(uid).get()).data()?.role === 'owner';

/** The link, which goes back to the page afterwards. Only to a page of the website or the admin. */
async function withPage({ config, admin }: OwnEmailWork, page: unknown, make: (back?: { url: string }) => Promise<string>): Promise<string> {
  const origins = [config.site.url, admin].flatMap((address) => (address ? [new URL(address).origin] : []));
  const url = typeof page === 'string' && URL.canParse(page) ? new URL(page) : null;
  try {
    if (url === null || !origins.includes(url.origin)) return await make();
    return await make({ url: url.href }).catch((error: unknown) => {
      // Firebase only goes back to a domain that the developer added there.
      if (!/continue-uri/.test(codeOf(error))) throw error;
      return make();
    });
  } catch (error) {
    throw new PluginError(codeOf(error) === 'auth/insufficient-permission' ? 'no-rights' : 'unavailable', `Firebase made no link (${codeOf(error)}).`);
  }
}
const codeOf = (error: unknown): string => {
  const code = (error as { code?: unknown } | null)?.code;
  return typeof code === 'string' && /^[a-z/-]{1,60}$/.test(code) ? code : 'unknown';
};

async function lookOf({ db, config }: OwnEmailWork, { name, link, language }: Ready): Promise<EmailLook> {
  const near = new Set([language, ...languagesOf(config).filter((one) => sameLanguage(one, language)), config.site.language]);
  const ids = [...near].map((one) => templateId(name, one));
  const found = await db.getAll(...ids.map((id) => db.collection(COLLECTIONS.templates).doc(id)));
  const own = Object.fromEntries(found.map((one) => [one.id, one.data()]));
  const { words, language: inLanguage } = wordsFor(config, name, language, own);
  const address = new URL(link);
  // Firebase's own page then speaks the same language.
  if (address.searchParams.has('oobCode')) address.searchParams.set('lang', inLanguage);
  return { language: inLanguage, site: config.site.name, words, link: address.href, color: config.plugins?.email?.color ?? EMAIL_COLOR };
}

/** Requests are only kept to count them. */
async function forgetOld({ db }: OwnEmailWork): Promise<void> {
  for (const name of [COLLECTIONS.emails, COLLECTIONS.emailTurns]) {
    const old = await db.collection(name).where('createdAt', '<', Timestamp.fromMillis(Date.now() - KEEP)).limit(50).get();
    const batch = db.batch();
    for (const one of old.docs) batch.delete(one.ref);
    if (!old.empty) await batch.commit();
  }
}
