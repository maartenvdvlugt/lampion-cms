/**
 * Forms that visitors fill in, and the messages that come out of them.
 *
 * The developer describes a form in lampion.config.ts, with its texts in every language of the
 * website. Anyone can write a message, also without the form. So firestore.rules limits how long
 * and how many, and `readMessage` turns what is stored into plain text that is safe to show.
 */
import type { Config } from './config.ts';
import { EMAIL_PATTERN, isEmail, MAX_EMAIL, PHONE_PATTERN } from './contact.ts';
import {
  parseFields,
  type ChoiceField,
  type ChoicesField,
  type DateField,
  type DateTimeField,
  type EmailField,
  type Field,
  type Fields,
  type LongTextField,
  type NumberField,
  type PhoneField,
  type TextField,
  type YesNoField,
} from './fields.ts';
import { baseOf, languagesOf, sameLanguage } from './languages.ts';
import { isObject, type Problem } from './problems.ts';

/** What a visitor can fill in. No photos or files: strangers can't upload anything. */
export type FormField =
  | TextField
  | LongTextField
  | EmailField
  | PhoneField
  | NumberField
  | YesNoField
  | DateField
  | DateTimeField
  | ChoiceField
  | ChoicesField;
export type FormFields = Readonly<Record<string, FormField>>;

/** What visitors read around the fields. */
export interface FormTexts {
  /** On the button, such as "Send". */
  button: string;
  /** Instead of the form, after sending: "Thank you. We answer within two days." */
  sent: string;
  /** When sending doesn't work. Give another way to reach you: "Call us at 020 555 0142." */
  failed: string;
}
/** More words in a form. Optional, by the name of a field. */
interface MoreTexts {
  /** A heading above this field: it and the next ones belong together, such as "Your address". */
  headings?: Readonly<Record<string, string>>;
  /** Inside an empty field, such as "Anna de Vries". It goes away while typing, so never explain anything here. */
  examples?: Readonly<Record<string, string>>;
}
export interface FormTranslation extends FormTexts, MoreTexts {
  fields: Readonly<Record<string, { label: string; hint?: string; options?: Readonly<Record<string, string>> }>>;
}
export interface Form extends FormTexts, MoreTexts {
  /** What it is called in the admin, such as "Contact form". Visitors don't see this. */
  label: string;
  fields: FormFields;
  /** The texts in the other languages of the website. */
  translations?: Readonly<Record<string, FormTranslation>>;
}
export type Forms = Readonly<Record<string, Form>>;

/** Also in `/messages` in firestore.rules. A text counts at most double, because of how it is stored. */
const MAX_FIELDS = 30;
const MAX_TOTAL = 8_000;
export const MAX_STORED = 20_000;
/** How many messages a whole website accepts in an hour. Also in firestore.rules. */
export const MAX_PER_HOUR = 30;

const KINDS = new Set<Field['kind']>(['text', 'longText', 'email', 'phone', 'number', 'yesNo', 'date', 'dateTime', 'choice', 'choices']);
const TEXTS = ['button', 'sent', 'failed'] as const;
const MORE = ['headings', 'examples'] as const;
/** Where a browser can show an example. */
const WITH_EXAMPLE = new Set<Field['kind']>(['text', 'longText', 'email', 'phone', 'number']);

/** The most characters someone can type. */
function longest(field: FormField): number {
  switch (field.kind) {
    case 'text':
      return field.maxLength ?? 200;
    case 'longText':
      return field.maxLength ?? 4_000;
    case 'email':
      return MAX_EMAIL;
    case 'choices':
      return Object.keys(field.options).join('","').length + 4;
    default:
      return 40;
  }
}

/** Adds what is wrong with the forms in the config. Field names are checked by `defineConfig`. */
export function checkForms(config: Config, mistakes: string[]): void {
  const main = config.site.language;
  for (const [name, form] of Object.entries(config.forms ?? {})) {
    const at = `forms.${name}`;
    const fields = Object.entries(form.fields);
    if (fields.length === 0 || fields.length > MAX_FIELDS) mistakes.push(`${at}.fields needs 1 to ${MAX_FIELDS} fields.`);
    for (const [field, { kind }] of fields) {
      if (!KINDS.has(kind)) mistakes.push(`${at}.fields.${field} is a ${kind} field, but a form can only have: ${[...KINDS].join(', ')}.`);
    }
    const total = fields.reduce((sum, [, field]) => sum + longest(field), 0);
    if (total > MAX_TOTAL) mistakes.push(`${at} can get ${total} characters, and a message can have ${MAX_TOTAL}. Give its text fields a lower maxLength.`);
    for (const text of TEXTS) if (form[text].trim() === '') mistakes.push(`${at}.${text} is empty.`);
    for (const more of MORE) {
      for (const [field, text] of Object.entries(form[more] ?? {})) {
        const kind = Object.hasOwn(form.fields, field) ? form.fields[field]!.kind : undefined;
        if (kind === undefined) mistakes.push(`${at}.${more}.${field} isn't a field of this form.`);
        else if (more === 'examples' && !WITH_EXAMPLE.has(kind)) mistakes.push(`${at}.examples.${field}: a ${kind} field can't show an example. Use hint.`);
        if (text.trim() === '') mistakes.push(`${at}.${more}.${field} is empty.`);
      }
    }

    for (const language of Object.keys(form.translations ?? {})) {
      if (language === main || !languagesOf(config).includes(language)) mistakes.push(`${at}.translations has "${language}", but that isn't in site.otherLanguages.`);
    }
    for (const language of languagesOf(config).slice(1)) {
      const words = wordsIn(config, form, language);
      if (words === null) {
        mistakes.push(`${at}.translations needs "${language}", because that is a language of the website.`);
      } else if (words !== form) {
        checkTranslation(form, words as FormTranslation, `${at}.translations.${language}`, mistakes);
      }
    }
  }
}

function checkTranslation(form: Form, words: FormTranslation, at: string, mistakes: string[]): void {
  for (const text of TEXTS) if (words[text].trim() === '') mistakes.push(`${at}.${text} is empty.`);
  for (const more of MORE) {
    for (const name of Object.keys(form[more] ?? {})) if (!words[more]?.[name]?.trim()) mistakes.push(`${at}.${more}.${name} is missing.`);
    for (const name of Object.keys(words[more] ?? {})) {
      if (!Object.hasOwn(form[more] ?? {}, name)) mistakes.push(`${at}.${more}.${name} isn't in the main language.`);
    }
  }
  for (const name of Object.keys(words.fields)) {
    if (!Object.hasOwn(form.fields, name)) mistakes.push(`${at}.fields.${name} isn't a field of this form.`);
  }
  for (const [name, field] of Object.entries(form.fields)) {
    const own = Object.hasOwn(words.fields, name) ? words.fields[name] : undefined;
    if (!own) mistakes.push(`${at}.fields.${name} is missing.`);
    else if (field.hint !== undefined && own.hint === undefined) mistakes.push(`${at}.fields.${name}.hint is missing.`);
    if (!own || !('options' in field)) continue;
    for (const option of Object.keys(field.options)) {
      if (!Object.hasOwn(own.options ?? {}, option)) mistakes.push(`${at}.fields.${name}.options.${option} is missing.`);
    }
  }
}

/** The form itself for the main language, a translation, or null when there is none. */
function wordsIn(config: Config, form: Form, language: string): Form | FormTranslation | null {
  const own = form.translations?.[language];
  if (own) return own;
  if (language === config.site.language || sameLanguage(language, config.site.language)) return form;
  const base = baseOf(config, language);
  return base === undefined ? null : wordsIn(config, form, base);
}

/** A form in one language. Plain data, so a server can hand it to the browser without the whole config. */
export interface FormInLanguage extends FormTexts, MoreTexts {
  name: string;
  language: string;
  fields: FormFields;
}

/** For the website. In a language that it doesn't have, you get the main language. */
export function formIn(config: Config, name: string, language: string = config.site.language): FormInLanguage {
  const form = config.forms && Object.hasOwn(config.forms, name) ? config.forms[name] : undefined;
  if (form === undefined) throw new Error(`There is no form "${name}" in lampion.config.ts.`);
  const known = languagesOf(config).includes(language) ? language : config.site.language;
  const words = wordsIn(config, form, known) ?? form;
  const fields = Object.entries(form.fields).map(([field, definition]): [string, FormField] => {
    const { label, hint, options } = (words.fields[field] ?? definition) as FormTranslation['fields'][string];
    return [field, {
      ...definition,
      label,
      ...(hint !== undefined && { hint }),
      ...('options' in definition && options && { options }),
    } as FormField];
  });
  const { button, sent, failed, headings, examples } = words;
  return { name, language: known, button, sent, failed, ...(headings && { headings }), ...(examples && { examples }), fields: Object.fromEntries(fields) };
}

/** One field, in the words of HTML. The browser then checks it, and explains a mistake in the visitor's language. */
export interface FormInput {
  name: string;
  label: string;
  hint: string | null;
  /** For `placeholder`. Always show the label too. */
  example: string | null;
  required: boolean;
  type: 'text' | 'email' | 'tel' | 'number' | 'date' | 'datetime-local' | 'checkbox' | 'textarea' | 'select' | 'checkboxes';
  /** Lets a browser fill it in, and tells people with some disabilities what it is for. */
  autocomplete: string | null;
  maxLength: number | null;
  pattern: string | null;
  min: number | null;
  max: number | null;
  /**
   * For `select` and `checkboxes`. The last one is a group: one checkbox for each option, all with the
   * name of the field. A browser can't check `required` on a group, so do that yourself.
   */
  options: { value: string; label: string }[];
}

const INPUTS = {
  text: 'text',
  longText: 'textarea',
  email: 'email',
  phone: 'tel',
  number: 'number',
  yesNo: 'checkbox',
  date: 'date',
  dateTime: 'datetime-local',
  choice: 'select',
  choices: 'checkboxes',
} as const;
/** Names of text fields that browsers know. */
const KNOWN: Readonly<Record<string, string>> = {
  name: 'name',
  firstName: 'given-name',
  lastName: 'family-name',
  company: 'organization',
  street: 'street-address',
  postalCode: 'postal-code',
  city: 'address-level2',
};

/** What to draw, in order. */
export const inputsOf = (form: FormInLanguage): FormInput[] =>
  Object.entries(form.fields).map(([name, field]) => ({
    name,
    label: field.label,
    hint: field.hint ?? null,
    example: textOf(form.examples, name),
    required: field.required ?? false,
    type: INPUTS[field.kind],
    autocomplete:
      field.kind === 'email' ? 'email'
      : field.kind === 'phone' ? 'tel'
      : field.kind === 'text' && Object.hasOwn(KNOWN, name) ? KNOWN[name]!
      : null,
    maxLength: ['text', 'longText', 'email', 'phone'].includes(field.kind) ? longest(field) : null,
    pattern: field.kind === 'email' ? EMAIL_PATTERN : field.kind === 'phone' ? PHONE_PATTERN : null,
    min: field.kind === 'number' ? (field.min ?? null) : null,
    max: field.kind === 'number' ? (field.max ?? null) : null,
    options: 'options' in field ? Object.entries(field.options).map(([value, label]) => ({ value, label })) : [],
  }));

const textOf = (texts: Readonly<Record<string, string>> | undefined, name: string): string | null =>
  texts && Object.hasOwn(texts, name) ? texts[name]! : null;

/**
 * The same fields, in groups. Each heading starts a new one: put its fields in a `<fieldset>` with
 * the heading as `<legend>`. Fields before the first heading have `heading: null`.
 */
export function groupsOf(form: FormInLanguage): { heading: string | null; inputs: FormInput[] }[] {
  const groups: { heading: string | null; inputs: FormInput[] }[] = [];
  for (const input of inputsOf(form)) {
    const heading = textOf(form.headings, input.name);
    if (heading !== null || groups.length === 0) groups.push({ heading, inputs: [] });
    groups.at(-1)!.inputs.push(input);
  }
  return groups;
}

/** A field that people don't see. Simple robots fill in everything, and then nothing is sent. */
export const TRAP = 'leave-this-empty';

/** What someone typed, by the name of the field. For a form on a page, use `typedIn`. */
export type Typed = (name: string) => unknown;
/** What someone typed in a form on a page: `typedIn(new FormData(form))`. */
export const typedIn = (data: { getAll(name: string): unknown[] }): Typed => (name) => {
  const all = data.getAll(name);
  return all.length > 1 ? all : all[0];
};

/** What is stored about a message. Nothing about the visitor, except what they typed. */
export interface StoredMessage {
  form: string;
  language: string;
  /** The values as JSON. One text, because the security rules can check how long that is. */
  fields: string;
}

/** The message to store, and what is wrong with it. Don't send it when there are problems. */
export function newMessage(form: FormInLanguage, typed: Typed): { message: StoredMessage; problems: Problem[] } {
  const raw: Record<string, unknown> = {};
  for (const [name, field] of Object.entries(form.fields)) {
    const value = typed(name);
    if (field.kind === 'choices') {
      const chosen = [value].flat().filter((one) => typeof one === 'string' && Object.hasOwn(field.options, one));
      if (chosen.length > 0) raw[name] = chosen;
      continue;
    }
    const text = typeof value === 'string' ? value.trim() : '';
    if (field.kind === 'yesNo') raw[name] = text !== '';
    else if (text !== '') raw[name] = field.kind === 'number' ? Number(text) : text;
  }
  const { problems } = parseFields(form.fields, raw);
  for (const [name, field] of Object.entries(form.fields)) {
    const at = `fields.${name}`;
    // A box such as "I agree" has to be ticked.
    if (field.kind === 'yesNo' && field.required && raw[name] !== true) problems.push({ path: at, code: 'required' });
    if (typeof raw[name] === 'string' && raw[name].length > longest(field)) problems.push({ path: at, code: 'too-long' });
  }
  return { message: { form: form.name, language: form.language, fields: JSON.stringify(raw) }, problems };
}

/** Has to be the place of a new message: the hour, and one of the numbers in it. Also in firestore.rules. */
export const messageId = (now: Date, place: number): string =>
  `${Math.floor(now.getTime() / 3_600_000)}-${String(place).padStart(2, '0')}`;

export interface MessagePart {
  name: string;
  label: string;
  field: FormField;
  value: unknown;
}
export interface Message {
  form: string;
  language: string;
  /** What was filled in, in the order of the form. All of it is text from a stranger. */
  parts: MessagePart[];
  /** The first line of text, which is usually the name. Empty when there is none. */
  from: string;
  /** A complete email address to answer to, or null. */
  email: string | null;
}

/** Characters that are invisible, or that turn the text after them around to mislead people. */
const HIDDEN = /[\u0000-\u0008\u000b-\u001f\u007f-\u009f\u061c\u180e\u200b\u200e\u200f\u202a-\u202e\u2060-\u2069\ufeff]/g;
const clean = (value: string): string => value.replace(/\r\n?/g, '\n').replace(HIDDEN, '');

/** Reads a stored message. Never fails, whatever a stranger stored. Show every value as text, never as HTML. */
export function readMessage(config: Config, data: unknown): Message {
  const stored = isObject(data) ? data : {};
  const text = (value: unknown) => (typeof value === 'string' ? value : '');
  const name = text(stored.form);
  const form = config.forms && Object.hasOwn(config.forms, name) ? config.forms[name] : undefined;
  const raw = parseJson(text(stored.fields).slice(0, MAX_STORED));
  const definitions: Fields = form?.fields ?? {};
  const { value: values } = parseFields(definitions, raw);

  const parts = Object.entries(form?.fields ?? {}).flatMap(([field, definition]): MessagePart[] => {
    const value = (values as Record<string, unknown>)[field];
    if (value === null || value === '' || (Array.isArray(value) && value.length === 0) || (value === false && raw[field] === undefined)) return [];
    return [{ name: field, label: definition.label, field: definition, value: typeof value === 'string' ? clean(value) : value }];
  });
  // Fields that the developer removed or renamed later. Without a label, but not lost.
  for (const [field, stored] of Object.entries(raw)) {
    const value = Array.isArray(stored) ? stored.filter((one) => typeof one === 'string').join(', ') : stored;
    if (Object.hasOwn(definitions, field) || !['string', 'number', 'boolean'].includes(typeof value) || parts.length >= MAX_FIELDS) continue;
    const label = clean(field).slice(0, 40);
    parts.push({ name: field, label, field: { kind: 'longText', label }, value: clean(String(value)) });
  }
  const first = parts.find(({ field }) => field.kind === 'text') ?? parts.find(({ field }) => field.kind === 'email');
  const email = parts.map(({ field, value }) => (field.kind === 'email' ? String(value) : '')).find(isEmail);
  return {
    form: name,
    language: text(stored.language),
    parts,
    from: String(first?.value ?? '').split('\n')[0]!.slice(0, 100),
    email: email ?? null,
  };
}

function parseJson(text: string): Record<string, unknown> {
  try {
    const value: unknown = JSON.parse(text);
    return isObject(value) ? value : {};
  } catch {
    return {};
  }
}
