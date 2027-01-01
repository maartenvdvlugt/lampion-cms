/**
 * The emails that a website can send in its own words: for a new password, to confirm an address,
 * and for an invitation. Without these, Firebase sends its standard ones.
 *
 * An owner writes the words in the admin. They are plain text, and the button always goes to an
 * address that the server makes. So no stored text can become HTML or a link.
 */
import type { Config } from './config.ts';
import { MAX_PER_HOUR, messageId } from './forms.ts';
import { directionOf, languagesOf, sameLanguage } from './languages.ts';
import { isObject } from './problems.ts';

export const EMAILS = ['password', 'confirm', 'invite'] as const;
export type EmailName = (typeof EMAILS)[number];

/** How long each part can be. Also in `/templates` in firestore.rules. */
export const EMAIL_LENGTHS = { subject: 150, text: 2000, button: 60, after: 1000 } as const;
/** What an owner can change. `after` is the small text below the button. */
export type EmailWords = Record<keyof typeof EMAIL_LENGTHS, string>;
export const EMAIL_PARTS = Object.keys(EMAIL_LENGTHS) as (keyof EmailWords)[];

const STANDARD: Record<'en' | 'nl', Record<EmailName, EmailWords>> = {
  en: {
    password: {
      subject: 'Choose a new password',
      text: 'You asked for a new password. Use the button to choose one.',
      button: 'Choose a new password',
      after: 'Didn’t ask for this? Then you don’t have to do anything. Your password stays the same.',
    },
    confirm: {
      subject: 'Confirm your email address',
      text: 'Use the button to confirm that this email address is yours.',
      button: 'Confirm my address',
      after: 'Didn’t make a login? Then you don’t have to do anything.',
    },
    invite: {
      subject: 'You can help with our website',
      text: 'You are invited to help with our website. Use the button to start.',
      button: 'Open the invitation',
      after: 'The link works once, and only for this email address. Don’t know us? Then you don’t have to do anything.',
    },
  },
  nl: {
    password: {
      subject: 'Kies een nieuw wachtwoord',
      text: 'Je hebt om een nieuw wachtwoord gevraagd. Gebruik de knop om er een te kiezen.',
      button: 'Nieuw wachtwoord kiezen',
      after: 'Heb je dit niet gevraagd? Dan hoef je niets te doen. Je wachtwoord blijft hetzelfde.',
    },
    confirm: {
      subject: 'Bevestig je e-mailadres',
      text: 'Gebruik de knop om te bevestigen dat dit e-mailadres van jou is.',
      button: 'Mijn adres bevestigen',
      after: 'Heb je geen login gemaakt? Dan hoef je niets te doen.',
    },
    invite: {
      subject: 'Je kunt meehelpen met onze website',
      text: 'Je bent uitgenodigd om mee te helpen met onze website. Gebruik de knop om te beginnen.',
      button: 'Uitnodiging openen',
      after: 'De link werkt één keer, en alleen voor dit e-mailadres. Ken je ons niet? Dan hoef je niets te doen.',
    },
  },
};

/** The words of Lampion itself, in the language or else in English. */
export const standardWords = (name: EmailName, language: string): EmailWords =>
  STANDARD[sameLanguage(language, 'nl') ? 'nl' : 'en'][name];
const hasStandard = (language: string): boolean => sameLanguage(language, 'nl') || sameLanguage(language, 'en');

/** The name of the document: "password_nl". */
export const templateId = (name: EmailName, language: string): string => `${name}_${language}`;

/** Invisible characters can hide something, or turn the text around. Line breaks stay. */
const clean = (text: string): string => text.replace(/[^\P{C}\n\u200c\u200d]/gu, '');

/** Reads what an owner wrote. Null when it isn't complete, so that nobody gets an email without a button. */
export function parseWords(data: unknown): EmailWords | null {
  if (!isObject(data)) return null;
  const read = (part: keyof EmailWords): string => {
    const value = data[part];
    if (typeof value !== 'string') return '';
    const text = clean(value.replace(/\r\n?/g, '\n')).trim().slice(0, EMAIL_LENGTHS[part]);
    return part === 'subject' || part === 'button' ? text.replace(/\s+/g, ' ') : text;
  };
  const words = { subject: read('subject'), text: read('text'), button: read('button'), after: read('after') };
  return words.subject && words.text && words.button ? words : null;
}

/**
 * The best words for someone who reads `language`, and the language they are really in. `own` has
 * what the owner wrote, by `templateId`.
 */
export function wordsFor(config: Config, name: EmailName, language: string, own: Readonly<Record<string, unknown>>): { words: EmailWords; language: string } {
  const ownIn = (one: string) => parseWords(Object.hasOwn(own, templateId(name, one)) ? own[templateId(name, one)] : null);
  const site = languagesOf(config);
  const near = [language, ...site.filter((one) => sameLanguage(one, language))];
  const options = hasStandard(language) ? near : [...near, config.site.language];
  for (const one of options) {
    const words = ownIn(one);
    if (words) return { words, language: one };
  }
  if (hasStandard(language)) return { words: standardWords(name, language), language };
  const main = hasStandard(config.site.language) ? config.site.language : 'en';
  return { words: standardWords(name, main), language: main };
}

// ---------- What it looks like ----------

export interface EmailLook {
  language: string;
  /** The name of the website, at the top. */
  site: string;
  words: EmailWords;
  link: string;
  color: string;
}
export const EMAIL_COLOR = '#22313a';

/** The same in the real email and in the preview. Mail programs only understand simple styles. */
export const emailStyles = (color: string) =>
  ({
    page: { margin: '0', padding: '24px 12px', backgroundColor: '#f2f4f5' },
    sheet: {
      maxWidth: '520px', margin: '0 auto', padding: '28px', backgroundColor: '#ffffff', borderRadius: '8px',
      fontFamily: 'Arial, Helvetica, sans-serif', fontSize: '16px', lineHeight: '1.5', color: '#1f2529',
    },
    site: { margin: '0 0 20px', fontSize: '18px', fontWeight: 'bold', color },
    text: { margin: '0 0 16px' },
    button: {
      display: 'inline-block', margin: '8px 0 24px', padding: '12px 20px', borderRadius: '6px', backgroundColor: color,
      color: '#ffffff', fontWeight: 'bold', textDecoration: 'none',
    },
    after: { margin: '0', fontSize: '14px', color: '#54616a' },
  }) as const;

/** Paragraphs, each with its lines. */
export const paragraphsOf = (text: string): string[][] =>
  text.split(/\n{2,}/).map((one) => one.split('\n')).filter((lines) => lines.some((line) => line.trim() !== ''));

const escaped = (text: string): string =>
  text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
const styleOf = (style: Readonly<Record<string, string>>): string =>
  escaped(Object.entries(style).map(([name, value]) => `${name.replace(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`)}:${value}`).join(';'));

/** Only for an email, and never for a page. Every text in it is escaped. */
export function emailHtml({ language, site, words, link, color }: EmailLook): string {
  if (!/^https?:\/\//.test(link)) throw new Error('The link of an email has to be a web address.');
  const styles = emailStyles(color);
  const paragraphs = (text: string, style: Readonly<Record<string, string>>) =>
    paragraphsOf(text).map((lines) => `<p style="${styleOf(style)}">${lines.map(escaped).join('<br>')}</p>`).join('\n');
  return [
    `<!doctype html>`,
    `<html lang="${escaped(language)}" dir="${directionOf(language)}">`,
    `<head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>${escaped(words.subject)}</title></head>`,
    `<body style="${styleOf(styles.page)}"><div style="${styleOf(styles.sheet)}">`,
    `<p style="${styleOf(styles.site)}">${escaped(site)}</p>`,
    paragraphs(words.text, styles.text),
    `<a href="${escaped(link)}" style="${styleOf(styles.button)}">${escaped(words.button)}</a>`,
    paragraphs(words.after, styles.after),
    `</div></body></html>`,
  ].join('\n');
}

/** For who reads email without HTML. */
export const emailText = ({ site, words, link }: EmailLook): string =>
  [site, words.text, `${words.button}:\n${link}`, words.after].filter((part) => part !== '').join('\n\n');

// ---------- Asking for one ----------

/**
 * What someone stores to get an email. Strangers can ask for a new password, so the name of the
 * document is a place in this hour, as with messages from a form. See `/emails` in firestore.rules.
 */
export type EmailRequest =
  | { kind: 'password'; email: string; language: string; page: string }
  | { kind: 'confirm'; uid: string; language: string; page: string }
  | { kind: 'invite'; uid: string; language: string; code: string }
  /** One of the three, to the owner who asks. */
  | { kind: 'test'; uid: string; language: string; name: EmailName };

/** The place of one request: its own document, and one of the three turns that a person has in an hour. */
export interface EmailPlace {
  id: string;
  turn: string;
}
/** How many emails one person gets in an hour. Also in `/emailTurns` in firestore.rules. */
const MAX_EACH = 3;

async function fingerprintOf(text: string): Promise<string> {
  const bytes = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text)));
  return [...bytes].map((byte) => byte.toString(16).padStart(2, '0')).join('');
}

/** The two documents of a request, by collection. Store them in one step, each with the time in `createdAt`. */
export const emailDocuments = ({ id, turn }: EmailPlace, request: EmailRequest) => ({
  emails: { id, data: { ...request, turn: turn.slice(-1) } },
  emailTurns: { id: turn, data: { request: id } },
});

/** True for a color that white words on a button are easy to read on (WCAG 2.2, 4.5 to 1). */
export function isButtonColor(color: string): boolean {
  if (!/^#[0-9a-f]{6}$/i.test(color)) return false;
  const [red, green, blue] = [1, 3, 5].map((at) => {
    const part = parseInt(color.slice(at, at + 2), 16) / 255;
    return part <= 0.04045 ? part / 12.92 : ((part + 0.055) / 1.055) ** 2.4;
  }) as [number, number, number];
  return 1.05 / (0.2126 * red + 0.7152 * green + 0.0722 * blue + 0.05) >= 4.5;
}

const asked = new Set<string>();
/**
 * Asks for an email in our own words, and tells whether that worked. If not, let Firebase send its
 * standard one. The same again always gives false: then the first one didn't arrive, so it is
 * better to try the other way. `store` adds what `emailDocuments` gives, and fails when Firebase refuses:
 * also when this person had three this hour already.
 */
export async function askLoginEmail(
  request: Extract<EmailRequest, { kind: 'password' | 'confirm' }>,
  store: (place: EmailPlace, request: EmailRequest) => Promise<unknown>,
): Promise<boolean> {
  const who = request.kind === 'password' ? request.email.toLowerCase() : request.uid;
  if (asked.has(`${request.kind} ${who}`)) return false;
  asked.add(`${request.kind} ${who}`);
  const asks = request.kind === 'password' ? { ...request, email: who } : request;
  // Browsers only make a fingerprint on a safe address. Then Firebase's own email is fine.
  const person = await fingerprintOf(`${request.kind} ${who}`).catch(() => null);
  if (person === null) return false;
  // Someone else can have the same place, so once more than there are turns.
  for (let tries = 0; tries <= MAX_EACH; tries++) {
    const id = messageId(new Date(), Math.floor(Math.random() * MAX_PER_HOUR));
    const stored = store({ id, turn: `${id.split('-')[0]}-${person}-${tries % MAX_EACH}` }, asks).then(() => true, () => false);
    // Without a connection Firebase keeps waiting.
    const waited = new Promise<null>((resolve) => setTimeout(resolve, 8_000, null));
    const answer = await Promise.race([stored, waited]);
    if (answer !== false) return answer === true;
  }
  return false;
}
