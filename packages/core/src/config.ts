/**
 * `lampion.config.ts` is the one file in which a developer describes the content.
 * The admin builds its screens from it, and the website reads content with it.
 */
import { CURRENCY, MAX_RELATED, type Fields } from './fields.ts';
import { DESCRIBES, type Describes } from './describes.ts';
import { checkForms, type Forms } from './forms.ts';
import { safeImageAddress } from './links.ts';
import type { WebsitePhoto } from './media.ts';
import { accountPath, LANGUAGE, languagesOf, pathIn, prefixOf } from './languages.ts';
import { checkPlugins, type Plugins } from './plugins.ts';
import { isSafeOrigin } from './preview.ts';

/** In version 1 content is for everyone, or for visitors who are logged in. */
export type KnownAudience = 'public' | 'members';

export interface ContentType<F extends Fields = Fields> {
  /** What the editor sees: "Contact" for one page, "News" for many. */
  label: string;
  /** What you can change there, in a few words. Shown under the label. */
  about?: string;
  /** What one of many is called, such as "post" or "product". For the button "New post". */
  itemLabel?: string;
  /** `one` is a fixed page such as Contact. `many` is a list such as news posts. */
  amount: 'one' | 'many';
  /**
   * The address on the website: "/contact", or "/news/:slug" for many.
   * Leave it out for content without a page of its own, such as reviews.
   */
  path?: string;
  /** The address in other languages: `{ de: '/kontakt' }`. Without the "/de" in front of it. */
  paths?: Readonly<Record<string, string>>;
  /**
   * For content without a path: the name of the page that shows it, such as `'about'`. **Preview** in
   * the admin opens that page. Without it: the home page.
   */
  shownOn?: string;
  /**
   * The part of the website this belongs to, to keep types together.
   * Without it, fixed pages are in "pages" and a list is in a section with its own name.
   */
  section?: string;
  /** Who may see a new item, until the editor changes it. Without it: everyone. */
  audience?: KnownAudience;
  /** What the title of an item is called, such as "Name" or "Question". Without it: "Title". */
  titleLabel?: string;
  /**
   * What the items are, for search engines and AI assistants: `'product'` or `'event'`.
   * `structuredData` uses it. See docs/ready-made-sets.md.
   */
  describes?: Describes;
  /**
   * The order of a list on the website.
   *
   * - `{ field: 'date', first: 'highest' }`: by a field, here with the newest date first.
   * - `'title'`: from A to Z. This is the default.
   * - `'by hand'`: the editor decides. For lists of up to a few hundred items.
   */
  order?: Order;
  fields: F;
}

export type Order = 'title' | 'by hand' | { field: string; first: 'highest' | 'lowest' };

export type ContentTypes = Readonly<Record<string, ContentType>>;

/** Without a setting, the one of the whole website counts. */
export interface OtherLanguage {
  /** Only needed when the language doesn't say it: "nl-BE" is Belgium. */
  country?: string;
  currency?: string;
  timeZone?: string;
}

export interface Config<T extends ContentTypes = ContentTypes> {
  site: {
    name: string;
    /** The address of the website, such as "https://kadecycles.example". */
    url: string;
    /** The main language, such as "nl" or "nl-NL". With a region, dates and numbers follow it. */
    language: string;
    /** For a website in more languages, or for more countries. Such as `{ de: {}, 'nl-BE': {} }`. */
    otherLanguages?: Readonly<Record<string, OtherLanguage>>;
    /** Such as "NL". Without it, the one in the main language counts, such as "nl-NL". */
    country?: string;
    /** Such as "EUR". Needed for price fields. */
    currency?: string;
    /** Such as "Europe/Amsterdam". */
    timeZone?: string;
  };
  /**
   * Lets visitors sign up and log in on the website, for pages that only members may see.
   * `account` is the address of the page where they do that: `{ account: '/account' }`.
   */
  visitors?: { account: string };
  /**
   * Photos that come with your website. Editors can choose them, also on Firebase's free plan,
   * where uploading isn't possible: `[{ address: '/photos/shop.jpg', alt: 'Our shop' }]`.
   */
  photos?: readonly WebsitePhoto[];
  types: T;
  /** What visitors can send you, such as a contact form. Messages arrive in the admin. */
  forms?: Forms;
  /** Extras with a server function. They need Firebase's Blaze plan. See docs/plug-ins.md. */
  plugins?: Plugins;
}

/** Type names and sections are stored with the content. The security rules use the names. */
export const NAME = /^[a-z][a-zA-Z0-9]{0,39}$/;
const PATH = /^\/(?:[\p{Ll}\p{Lo}\p{M}\p{N}-]+(?:\/[\p{Ll}\p{Lo}\p{M}\p{N}-]+)*)?$/u;
const PATH_WITH_SLUG = /^(?:\/[\p{Ll}\p{Lo}\p{M}\p{N}-]+)*\/:slug$/u;

/** Checks the config and gives it back. A mistake stops the build with an explanation. */
export function defineConfig<const T extends ContentTypes>(config: Config<T>): Config<T> {
  const mistakes: string[] = [];
  const paths = new Map<string, string>();
  const accounts = new Set<string>();

  if (!URL.canParse(config.site.url) || !/^https?:$/.test(new URL(config.site.url).protocol)) {
    mistakes.push(`site.url is "${config.site.url}", but must be a full address such as "https://example.com".`);
  } else if (!isSafeOrigin(config.site.url)) {
    mistakes.push(`site.url is "${config.site.url}", but has to start with https://. The preview sends drafts there.`);
  }
  (config.photos ?? []).forEach(({ address, alt }, i) => {
    if (safeImageAddress(address) === null) mistakes.push(`photos.${i}.address is "${address}", but must look like "/photos/shop.jpg".`);
    if (alt.trim() === '') mistakes.push(`photos.${i}.alt is empty. Say what is in the photo, for people who can't see it.`);
  });
  const sound = { ...config, site: checkLanguages(config.site, mistakes) };
  const languages = languagesOf(sound);
  const { visitors } = config;
  if (visitors !== undefined) {
    if (!PATH.test(visitors.account) || visitors.account === '/') {
      mistakes.push(`visitors.account is "${visitors.account}", but must look like "/account".`);
    } else {
      for (const language of languages) accounts.add(accountPath(sound, language)!);
    }
  }
  for (const [name, type] of Object.entries(config.types)) {
    const at = `types.${name}`;
    if (type.audience === 'members' && visitors === undefined) {
      mistakes.push(`${at}.audience is "members", so visitors must be able to log in. Add visitors: { account: '/account' }.`);
    }
    if (!NAME.test(name)) {
      mistakes.push(`${at}: use a name that starts with a small letter and has only letters and numbers, such as "newsPost".`);
    }
    if (type.section !== undefined && !NAME.test(type.section)) {
      mistakes.push(`${at}.section is "${type.section}": use letters and numbers only, such as "news".`);
    }
    const all = [[`${at}.path`, type.path], ...Object.entries(type.paths ?? {}).map(([one, path]) => [`${at}.paths.${one}`, path])] as const;
    for (const [where, path] of all) {
      if (path === undefined) continue;
      if (type.amount === 'one' && !PATH.test(path)) {
        mistakes.push(`${where} is "${path}", but must look like "/contact".`);
      }
      if (type.amount === 'many' && !PATH_WITH_SLUG.test(path)) {
        mistakes.push(`${where} is "${path}", but must end in ":slug", such as "/news/:slug".`);
      }
    }
    if (type.shownOn !== undefined) {
      const page = Object.hasOwn(config.types, type.shownOn) ? config.types[type.shownOn] : undefined;
      if (type.path !== undefined) mistakes.push(`${at}.shownOn is only for content without a path.`);
      else if (page?.amount !== 'one' || page.path === undefined) mistakes.push(`${at}.shownOn is "${type.shownOn}", but must be the name of a fixed page with a path, such as "home".`);
    }
    for (const one of Object.keys(type.paths ?? {})) {
      if (type.path === undefined) mistakes.push(`${at}.paths needs a path for the main language too.`);
      if (!Object.hasOwn(config.site.otherLanguages ?? {}, one)) mistakes.push(`${at}.paths has "${one}", but that isn't in site.otherLanguages.`);
    }
    for (const language of type.path === undefined ? [] : languages) {
      // With the real slugs filled in, two lists can only clash when their paths are the same.
      const path = pathIn(sound, type, language, ':slug')!;
      if (accounts.has(path)) mistakes.push(`${at}.path is the same as visitors.account.`);
      const other = paths.get(path);
      if (other === name) continue;
      if (other !== undefined) mistakes.push(`${at}.path is the same as the path of "${other}"${language === languages[0] ? '' : ` in "${language}"`}.`);
      else paths.set(path, name);
    }
    for (const language of languages.slice(1)) {
      const prefix = prefixOf(sound, language);
      if (type.path === prefix || type.path?.startsWith(`${prefix}/`)) {
        mistakes.push(`${at}.path starts with "${prefix}", but that is where the website in "${language}" is.`);
      }
    }
    if (config.site.currency === undefined && hasPrice(type.fields)) {
      mistakes.push(`${at} has a price, so site.currency is needed, such as "EUR".`);
    }
    if (type.order !== undefined && type.amount === 'one') {
      mistakes.push(`${at}.order only works for a type with amount "many".`);
    }
    if (typeof type.order === 'object') {
      const kind = Object.hasOwn(type.fields, type.order.field) ? type.fields[type.order.field]?.kind : undefined;
      if (kind !== 'date' && kind !== 'dateTime' && kind !== 'number' && kind !== 'text') {
        mistakes.push(`${at}.order uses "${type.order.field}", but that must be a date, number or text field of this type.`);
      }
    }
    for (const [field, kind] of Object.entries(type.describes === undefined ? {} : DESCRIBES[type.describes])) {
      const own = Object.hasOwn(type.fields, field) ? type.fields[field] : undefined;
      if (own !== undefined && own.kind !== kind) {
        mistakes.push(`${at}.fields.${field} must be a ${kind} field, because this type describes a ${type.describes}. Give it another name, or leave out "describes".`);
      }
    }
    checkFieldNames(type.fields, `${at}.fields`, mistakes);
    checkRelated(config.types, type.fields, `${at}.fields`, mistakes);
  }
  for (const [name, form] of Object.entries(config.forms ?? {})) {
    if (!NAME.test(name)) mistakes.push(`forms.${name}: use a name that starts with a small letter and has only letters and numbers, such as "contact".`);
    checkFieldNames(form.fields, `forms.${name}.fields`, mistakes);
  }
  checkForms(sound, mistakes);
  checkPlugins(sound, mistakes);
  if (mistakes.length > 0) {
    throw new Error(`lampion.config.ts has ${mistakes.length === 1 ? 'a mistake' : 'mistakes'}:\n- ${mistakes.join('\n- ')}`);
  }
  return config;
}

const hasPrice = (fields: Fields): boolean =>
  Object.values(fields).some((field) => field.kind === 'price' || (field.kind === 'list' && hasPrice(field.fields)));

/** Gives back the site with only the languages that can be used, so one mistake doesn't lead to more. */
function checkLanguages(site: Config['site'], mistakes: string[]): Config['site'] {
  const good = languagesOf({ site, types: {} }).filter((language, i, all) => {
    const at = i === 0 ? 'site.language' : 'site.otherLanguages';
    let proper: string | undefined;
    try {
      proper = Intl.getCanonicalLocales(language)[0];
    } catch {
      // Not a language at all. Handled below.
    }
    if (proper !== language || !LANGUAGE.test(language)) {
      mistakes.push(`${at} has "${language}", but must be a language such as "nl" or "nl-BE"${proper && LANGUAGE.test(proper) ? `. Did you mean "${proper}"?` : '.'}`);
      return false;
    }
    if (i > 0 && language === all[0]) mistakes.push(`${at} has "${language}", but that is the main language already.`);
    return i === 0 || language !== all[0];
  });
  for (const [at, { country, currency, timeZone }] of [
    ['site', site] as const,
    ...Object.entries(site.otherLanguages ?? {}).map(([name, other]) => [`site.otherLanguages.${name}`, other] as const),
  ]) {
    if (country !== undefined && !/^[A-Z]{2}$/.test(country)) {
      mistakes.push(`${at}.country is "${country}", but must be two capitals, such as "NL".`);
    }
    if (currency !== undefined && !CURRENCY.test(currency)) {
      mistakes.push(`${at}.currency is "${currency}", but must be three capitals, such as "EUR".`);
    }
    if (timeZone !== undefined && !isTimeZone(timeZone)) {
      mistakes.push(`${at}.timeZone is "${timeZone}", but must be a place such as "Europe/Amsterdam".`);
    }
  }
  return {
    ...site,
    language: good.includes(site.language) ? site.language : 'en',
    otherLanguages: Object.fromEntries(good.filter((one) => one !== site.language).map((one) => [one, {}])),
  };
}

function isTimeZone(timeZone: string): boolean {
  try {
    return new Intl.DateTimeFormat('en', { timeZone }) instanceof Intl.DateTimeFormat;
  } catch {
    return false;
  }
}

function checkFieldNames(fields: Fields, at: string, mistakes: string[]): void {
  for (const [name, field] of Object.entries(fields)) {
    if (!NAME.test(name)) {
      mistakes.push(`${at}.${name}: use a name that starts with a small letter and has only letters and numbers.`);
    }
    if (field.kind === 'list') {
      if (Object.hasOwn(field.fields, 'id')) {
        mistakes.push(`${at}.${name}.fields.id: "id" is used by Lampion itself. Choose another name.`);
      }
      checkFieldNames(field.fields, `${at}.${name}.fields`, mistakes);
    }
  }
}

function checkRelated(types: ContentTypes, fields: Fields, at: string, mistakes: string[]): void {
  for (const [name, field] of Object.entries(fields)) {
    if (field.kind === 'list') checkRelated(types, field.fields, `${at}.${name}.fields`, mistakes);
    if (field.kind !== 'related') continue;
    if (field.to.length === 0) mistakes.push(`${at}.${name}.to is empty. Name the types to choose from, such as ["news"].`);
    for (const one of field.to) if (!Object.hasOwn(types, one)) mistakes.push(`${at}.${name}.to has "${one}", but there is no type with that name.`);
    if (field.max !== undefined && !(Number.isInteger(field.max) && field.max >= 1 && field.max <= MAX_RELATED)) mistakes.push(`${at}.${name}.max must be a number from 1 to ${MAX_RELATED}.`);
  }
}

export const sectionOf = (name: string, type: ContentType): string =>
  type.section ?? (type.amount === 'one' ? 'pages' : name);
