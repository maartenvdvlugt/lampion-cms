/**
 * Emails to people on the team: for each message from a form, and a test.
 *
 * What is in a message was typed by a stranger. So it only goes in the email as plain text, and
 * never in the subject or the sender.
 */
import { can, COLLECTIONS, formatsOf, isPlainEmail, MAX_RECIPIENTS, readMessage, ROLES, type MessagePart, type Right } from '@lampion-cms/core';
import type { Auth } from 'firebase-admin/auth';
import { send } from './email.ts';
import { takeTurn, type Limit } from './limits.ts';
import { textsIn } from './texts.ts';
import { report, type Work } from './work.ts';

export interface EmailWork extends Work {
  auth: Pick<Auth, 'getUser'>;
  /** The address of the admin, for a link in the email. */
  admin: string | undefined;
}

/** A form accepts 30 messages an hour. An email for each of those would fill a mailbox. */
export const MESSAGE_LIMIT: Limit = { hour: 10, day: 30 };
export const TEST_LIMIT: Limit = { hour: 5, day: 20 };

interface Person {
  email: string;
  language: string;
}
/** Someone on the team who has this right now, and not when the setting was made. Otherwise null. */
export async function personWith({ db, auth, config }: EmailWork, uid: unknown, right: Right): Promise<Person | null> {
  if (typeof uid !== 'string' || !/^[^/]{1,128}$/.test(uid)) return null;
  const member = (await db.collection(COLLECTIONS.team).doc(uid).get()).data();
  const role = member?.role as unknown;
  if (!member || typeof role !== 'string' || role === '' || role.includes('/')) return null;
  const rights: unknown = Object.hasOwn(ROLES, role)
    ? ROLES[role as keyof typeof ROLES]
    : (await db.collection(COLLECTIONS.roles).doc(role).get()).data()?.rights;
  if (!Array.isArray(rights) || !can(rights as Right[], right)) return null;
  const user = await auth.getUser(uid).catch(() => null);
  if (!user?.email || user.disabled || !isPlainEmail(user.email)) return null;
  return { email: user.email, language: typeof member.language === 'string' ? member.language : config.site.language };
}

export async function emailMessage(work: EmailWork, event: string, message: unknown): Promise<number> {
  const { config, db, admin } = work;
  const chosen: unknown = (await db.collection(COLLECTIONS.settings).doc('emails').get()).data()?.messagesTo;
  if (!Array.isArray(chosen) || chosen.length === 0) return 0;
  const people = (await Promise.all([...new Set(chosen)].slice(0, MAX_RECIPIENTS).map((uid) => personWith(work, uid, 'messages.manage')))).filter((one) => one !== null);
  if (people.length === 0) return 0;
  const turn = await takeTurn(db, 'messages', event, MESSAGE_LIMIT);
  if (turn === null) return 0;

  const { form, parts, email } = readMessage(config, message);
  const label = config.forms && Object.hasOwn(config.forms, form) ? config.forms[form]!.label : config.site.name;
  let sent = 0;
  await report(work, 'email', async () => {
    for (const { email: to, language } of people) {
      const t = textsIn(language);
      const replyTo = email !== null && isPlainEmail(email) ? email : null;
      const text = [
        t.message.intro(config.site.name),
        ...parts.map((part) => `${part.label}:\n${inWords(work, language, part)}`),
        '—',
        ...(replyTo ? [t.message.answer] : []),
        t.message.careful,
        ...(admin ? [`${t.message.open} ${admin.replace(/\/$/, '')}/#/messages`] : []),
        ...(turn.fullUntil !== null ? [t.message.last] : []),
      ].join('\n\n');
      await send(work, { to, subject: t.message.subject(label), text, replyTo, key: `${event}-${sent}` });
      sent++;
    }
  });
  return sent;
}

/** A value of a message as text. */
function inWords({ config }: Work, language: string, { field, value }: MessagePart): string {
  const t = textsIn(language);
  const formats = formatsOf(config, language);
  switch (field.kind) {
    case 'yesNo':
      return value === true ? t.yes : t.no;
    case 'choice':
      return Object.hasOwn(field.options, String(value)) ? field.options[String(value)]! : String(value);
    case 'choices':
      return (value as string[]).map((one) => field.options[one] ?? one).join(', ');
    case 'date':
      return formats.date(String(value));
    case 'dateTime':
      return formats.dateTime(String(value));
    default:
      return String(value);
  }
}

/** Only ever to the owner who asked for it. */
export async function emailTest(work: EmailWork, event: string, asked: Record<string, unknown> | undefined): Promise<boolean> {
  const owner = await personWith(work, asked?.by, 'settings.manage');
  if (owner === null || (await takeTurn(work.db, 'email-test', event, TEST_LIMIT)) === null) return false;
  const { subject, text } = textsIn(owner.language).test(work.config.site.name);
  const isSent = await report(work, 'email', () => send(work, { to: owner.email, subject, text, key: event }));
  // The owner sees that it works again, so the website's own emails can go out again too.
  if (isSent) await work.db.collection(COLLECTIONS.plugins).doc('email').update({ brokenUntil: null });
  return isSent;
}
