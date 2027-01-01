/**
 * An item is one page, post or other piece of content.
 *
 * Every item is stored as the developer's own `fields` inside a small fixed
 * wrapper. The security rules check the wrapper, so its shape is the same on
 * every website. Change it here and in firebase/firestore.rules together.
 */
import { sectionOf, type Config, type ContentType, type ContentTypes } from './config.ts';
import { parseFields, type ValuesOf } from './fields.ts';
import { languagesOf, pathIn, sameLanguage } from './languages.ts';
import { audienceOfUpload, uploadsIn } from './media.ts';
import { addAll, isObject, type Problem } from './problems.ts';
import { allTranslations, contentIn, isIn, isSame, LEFT_OUT, settled, slugIn, type Translations } from './translations.ts';

/** The version of the wrapper. Goes up when stored content has to be converted. */
export const SCHEMA = 1;

export const COLLECTIONS = {
  team: 'team',
  invites: 'invites',
  roles: 'roles',
  settings: 'settings',
  visitors: 'visitors',
  blocked: 'blocked',
  drafts: 'drafts',
  published: 'published',
  versions: 'versions',
  purged: 'purged',
  turns: 'turns',
  orders: 'orders',
  messages: 'messages',
  media: 'media',
  plugins: 'plugins',
  usage: 'usage',
  emails: 'emails',
  emailTurns: 'emailTurns',
  templates: 'templates',
} as const;

/** What a draft and its published copy have in common. */
export interface Content {
  schema: typeof SCHEMA;
  type: string;
  section: string;
  audience: string;
  /** The last part of the address, or null when the item has no address of its own. */
  slug: string | null;
  title: string;
  /** The title for search engines and social media. Empty to make it from `title`. */
  searchTitle: string;
  /** One or two sentences for search engines and social media. */
  description: string;
  fields: Record<string, unknown>;
  /**
   * What the website sorts a list by, copied from the field in `order`. Every website can
   * then use the same database index. Null for a fixed page, or a list ordered by hand.
   */
  sort: string | number | null;
  /** What is different in other languages and regions. Empty on a website with one language. */
  translations: Translations;
  /** The uploaded files it uses, so Media can tell where a file is needed. */
  files: string[];
  /** Goes up by one with every save. Protects against overwriting someone else's work. */
  revision: number;
}

/** Only the team can read this. `Time` is a Firestore timestamp, or its server-time placeholder. */
export interface Draft<Time = unknown> extends Content {
  createdAt: Time;
  createdBy: string;
  updatedAt: Time;
  updatedBy: string;
  /** Set when the item is in the bin. */
  deletedAt: Time | null;
  /** Translations that visitors can't see, so they never go on the website. See `settled`. */
  resting: Translations;
}

/** Visitors can read this, so it says nothing about who wrote it. */
export interface Published<Time = unknown> extends Content {
  /**
   * Every slug it has or had, so the website finds it and old links keep working. In other
   * languages with the language in front: "spring", "de/fruehling". See `slugKeys`.
   */
  slugs: string[];
  /** The id of this version in the history. */
  version: string;
  firstPublishedAt: Time;
  publishedAt: Time;
}

/**
 * One version in the history. Every publish adds one, and nobody can change it.
 * Only the team can read this.
 */
export interface Version<Time = unknown> extends Content {
  item: string;
  slugs: string[];
  publishedAt: Time;
  publishedBy: string;
}

// Letters without capitals, in every script. Also in `isSlug` in firestore.rules.
const SLUG = /^[\p{Ll}\p{Lo}\p{M}\p{N}]+(?:-[\p{Ll}\p{Lo}\p{M}\p{N}]+)*$/u;
export const MAX_SLUG = 100;
export const MAX_SLUGS = 200;

export const isSlug = (value: unknown): value is string =>
  typeof value === 'string' && value.length <= MAX_SLUG && SLUG.test(value);

/** "Où est le café?" becomes "ou-est-le-cafe". Other scripts stay as they are. */
export function slugFrom(title: string, language = ''): string {
  return (/^de\b/.test(language) ? title.replace(/[äöü]/gi, (letter) => `${letter}e`) : title)
    // The address is much shorter, and a very long title makes the patterns below slow.
    .slice(0, 1000)
    .normalize('NFKD')
    // Only accents on Latin letters. In many other scripts the marks are part of the word.
    .replace(/(?<=\p{Script=Latin}\p{M}*)\p{M}/gu, '')
    .normalize('NFC')
    .toLowerCase()
    .replace(/ß/g, 'ss')
    .replace(/æ/g, 'ae')
    .replace(/œ/g, 'oe')
    .replace(/ø/g, 'o')
    .replace(/ł/g, 'l')
    .replace(/['’]/g, '')
    .replace(/[^\p{Ll}\p{Lo}\p{M}\p{N}]+/gu, '-')
    .slice(0, MAX_SLUG)
    .replace(/^-+|-+$/g, '');
}

/** What an editor can change about an item. `translations` has all of them, also what visitors can't see. */
export type Changes = Partial<
  Pick<Content, 'title' | 'slug' | 'audience' | 'searchTitle' | 'description' | 'fields' | 'translations'>
>;
interface By<Time> {
  uid: string;
  now: Time;
}

function typeOf(config: Config, name: string): ContentType {
  const type = Object.hasOwn(config.types, name) ? config.types[name] : undefined;
  if (type === undefined) throw new Error(`There is no type "${name}" in lampion.config.ts.`);
  return type;
}

/** The parts of the wrapper that follow from the content itself. */
function derived(type: ContentType, title: string, fields: Record<string, unknown>) {
  const order = type.amount === 'one' ? 'by hand' : (type.order ?? 'title');
  const value = order === 'by hand' ? null : order === 'title' ? title : (fields[order.field] ?? '');
  const sort =
    typeof value === 'string' ? value.trim().toLowerCase().slice(0, 200)
    : typeof value === 'number' ? value
    : null;
  return { sort, files: [...new Set(uploadsIn(fields).map((upload) => upload.path))].sort() };
}

/** A new draft, ready to save. A fixed page uses the name of its type as its id. */
export function newDraft<Time>(
  config: Config,
  typeName: string,
  by: By<Time>,
  content: Changes = {},
): Draft<Time> {
  const type = typeOf(config, typeName);
  const title = content.title ?? (type.amount === 'one' ? type.label : '');
  const hasSlug = type.amount === 'many' && type.path !== undefined;
  const fields = content.fields ?? {};
  return {
    schema: SCHEMA,
    type: typeName,
    section: sectionOf(typeName, type),
    audience: content.audience ?? type.audience ?? 'public',
    slug: hasSlug ? (content.slug ?? (slugFrom(title, config.site.language) || null)) : null,
    title,
    searchTitle: content.searchTitle ?? '',
    description: content.description ?? '',
    fields,
    ...derived(type, title, fields),
    ...settled(config, content.translations ?? {}),
    revision: 1,
    createdAt: by.now,
    createdBy: by.uid,
    updatedAt: by.now,
    updatedBy: by.uid,
    deletedAt: null,
  };
}

/** The draft after a change, ready to save. */
export function changedDraft<Time>(
  config: Config,
  draft: Draft<Time>,
  changes: Changes,
  by: By<Time>,
): Draft<Time> {
  const next = { ...draft, ...changes };
  const type = typeOf(config, draft.type);
  return {
    ...next,
    // From the config, so a stored draft with another one is right again after saving.
    section: sectionOf(draft.type, type),
    // Not in a draft from before this existed.
    searchTitle: next.searchTitle ?? '',
    ...derived(type, next.title, next.fields),
    ...settled(config, changes.translations ?? allTranslations(draft)),
    revision: draft.revision + 1,
    updatedAt: by.now,
    updatedBy: by.uid,
  };
}

/**
 * "Put an old version back": its content becomes the draft, which can then be published.
 * A translation that wasn't on the website yet at the time stays in the draft. So does the text of
 * a language that was left out, because the history doesn't have it.
 */
export const restoredDraft = <Time>(
  config: Config,
  draft: Draft<Time>,
  { title, slug, audience, searchTitle, description, fields, translations }: Version<Time>,
  by: By<Time>,
): Draft<Time> => {
  const all = allTranslations(draft);
  for (const [language, one] of Object.entries(translations)) {
    all[language] = one.hidden && all[language] ? { ...all[language], hidden: true } : one;
  }
  return changedDraft(config, draft, { title, slug, audience, searchTitle, description, fields, translations: all }, by);
};

/** Which languages to publish. What isn't named stays as it is on the website. */
export interface What {
  /** False to leave the main language as it is. Only works when the item is on the website. */
  main?: boolean;
  /** Without it: every translation in the draft, also when it isn't finished. */
  translations?: readonly string[];
}

/**
 * What to write when a draft is published, all in one step: the copy for the
 * website and the new version in the history.
 *
 * `last` is the copy that is on the website now, or else the newest version in
 * the history. It keeps old addresses working.
 */
export function publication<Time>(
  draft: Draft<Time>,
  last: Published<Time> | Version<Time> | null,
  ids: { item: string; version: string },
  by: By<Time>,
  what: What = {},
): { published: Published<Time>; version: Version<Time> } {
  const live = last !== null && 'firstPublishedAt' in last ? last : null;
  if (what.main === false && live === null) throw new Error('The main language has to be on the website first.');
  const translations: Translations = { ...live?.translations };
  // A language that is left out always comes along. Otherwise its texts stay where everyone can read them.
  const leftOut = Object.keys(draft.translations).filter((language) => draft.translations[language]!.hidden === true);
  for (const language of [...(what.translations ?? Object.keys({ ...translations, ...draft.translations })), ...leftOut]) {
    const translation = draft.translations[language];
    if (translation === undefined) delete translations[language];
    else translations[language] = translation;
  }
  for (const [language, { hidden }] of Object.entries(translations)) {
    if (hidden === true) translations[language] = LEFT_OUT;
  }
  const from = what.main === false ? live! : draft;
  // Named one by one, so nothing about who wrote it ends up on the website.
  const content: Content = {
    schema: from.schema,
    type: from.type,
    section: from.section,
    audience: from.audience,
    slug: from.slug,
    title: from.title,
    searchTitle: from.searchTitle ?? '',
    description: from.description,
    fields: from.fields,
    translations,
    sort: from.sort,
    files: from.files,
    revision: from.revision,
  };
  const now = [
    ...(content.slug === null ? [] : [content.slug]),
    ...Object.entries(translations).flatMap(([language, { slug }]) => (slug === null ? [] : [`${language}/${slug}`])),
  ];
  // The oldest ones go first when there are too many.
  const slugs = [...new Set([...now, ...(last?.slugs ?? [])])].slice(0, MAX_SLUGS);
  const shared = { ...content, slugs, publishedAt: by.now };
  return {
    published: {
      ...shared,
      version: ids.version,
      firstPublishedAt: live?.firstPublishedAt ?? by.now,
    },
    version: { ...shared, item: ids.item, publishedBy: by.uid },
  };
}

/** True when visitors see exactly what is in the draft: the lantern is lit. */
export const isUpToDate = (draft: Draft, published: Published | null): boolean =>
  published !== null &&
  published.revision === draft.revision &&
  isSame(published.translations, draft.translations);

/**
 * What to look for in `slugs`, to find the item at an address: `array-contains-any`.
 * There can be more than one. Use the one where `path` from `parseItem` is the address.
 * When none is, it is an old address, and the visitor should go to the `path` of the item.
 */
export const slugKeys = (config: Config, language: string, slug: string): string[] =>
  language === config.site.language
    ? [slug]
    : [slug, ...languagesOf(config).slice(1).filter((one) => sameLanguage(one, language)).map((one) => `${one}/${slug}`)];

/** An item that is safe to show. `type` tells you which fields it has. */
export type Item<T extends ContentTypes = ContentTypes> = {
  [Name in keyof T & string]: {
    id: string;
    type: Name;
    section: string;
    audience: string;
    /** The language of this text. For the `lang` attribute of the page. */
    language: string;
    /** The address on the website, or null when the item has no page of its own. */
    path: string | null;
    /** Every language it is in, with the address there. For the menu to switch language. */
    languages: { language: string; path: string | null }[];
    /**
     * What is still in the main language, such as "fields.text". Give that part of the page
     * its own `lang` attribute, so screen readers pronounce it well.
     */
    untranslated: string[];
    title: string;
    /** For search engines and social media. Empty when nobody filled it in: then use `title`. */
    searchTitle: string;
    description: string;
    fields: ValuesOf<T[Name]['fields']>;
  };
}[keyof T & string];

/**
 * Reads a draft or a published copy.
 *
 * - On the website: show `item`, and skip it when it is null.
 * - In the admin: don't publish while there are `problems`.
 *
 * `language` is one of the languages in the config. Without it you get the main language.
 */
export function parseItem<const T extends ContentTypes>(
  config: Config<T>,
  id: string,
  raw: unknown,
  language: string = config.site.language,
): { item: Item<T> | null; problems: Problem[] } {
  const refuse = (path: string, code: Problem['code']) => ({ item: null, problems: [{ path, code }] });

  if (!isObject(raw)) return refuse('', 'wrong-kind');
  const name = raw.type;
  const type =
    typeof name === 'string' && Object.hasOwn(config.types, name) ? config.types[name] : undefined;
  if (typeof name !== 'string' || type === undefined) return refuse('type', 'unknown-type');
  // The security rules check the id too. Together they keep an item of a list from taking the place of a page.
  if (raw.section !== sectionOf(name, type)) return refuse('section', 'wrong-section');
  const atId = Object.hasOwn(config.types, id) ? config.types[id] : undefined;
  if ((type.amount === 'one' || atId?.amount === 'one') && id !== name) return refuse('id', 'wrong-id');
  if (typeof raw.audience !== 'string') return refuse('audience', 'wrong-kind');

  const all = languagesOf(config);
  if (!all.includes(language) || !isIn(config, raw, language)) return refuse('language', 'not-in-language');

  const hasSlug = type.path !== undefined && type.amount === 'many';
  const addressIn = (one: string): { slug: string | null } | null => {
    const slug = slugIn(config, raw, one);
    return !hasSlug ? { slug: null } : isSlug(slug) ? { slug } : null;
  };
  const address = addressIn(language);
  if (address === null) return refuse('slug', 'bad-slug');

  const problems: Problem[] = [];
  const content = contentIn(config, type, raw, language);
  const title = typeof content.title === 'string' ? content.title : '';
  if (title.trim() === '') problems.push({ path: 'title', code: 'required' });
  const { value: fields, problems: inFields } = parseFields(type.fields, content.fields);
  addAll(problems, inFields);
  addAll(problems, hiddenFiles(fields, raw.audience));

  const item = {
    id,
    type: name,
    section: raw.section,
    audience: raw.audience,
    language,
    path: pathIn(config, type, language, address.slug),
    languages: all.flatMap((one) => {
      const there = isIn(config, raw, one) ? addressIn(one) : null;
      return there === null ? [] : [{ language: one, path: pathIn(config, type, one, there.slug) }];
    }),
    untranslated: content.untranslated,
    title,
    searchTitle: typeof content.searchTitle === 'string' ? content.searchTitle.trim() : '',
    description: typeof content.description === 'string' ? content.description : '',
    fields,
  };
  return { item: item as unknown as Item<T>, problems };
}

/** Finds files that the readers of this item aren't allowed to see. */
const hiddenFiles = (fields: unknown, audience: string): Problem[] =>
  uploadsIn(fields)
    .filter(({ path }) => !['public', audience].includes(audienceOfUpload(path) ?? ''))
    .map(({ at }) => ({ path: at, code: 'file-not-visible' }));

/**
 * Puts a list in the order that the editor made by hand. `stored` is the document
 * in `orders` with the name of the type. Items it doesn't mention come last.
 */
export function inOrder<T extends { id: string }>(
  config: Config,
  typeName: string,
  items: readonly T[],
  stored: unknown,
): T[] {
  const known =
    isObject(stored) &&
    Array.isArray(stored.ids) &&
    stored.section === sectionOf(typeName, typeOf(config, typeName));
  const place = new Map((known ? (stored.ids as unknown[]) : []).map((id, i) => [id, i]));
  const placeOf = (item: T) => place.get(item.id) ?? Infinity;
  return items.toSorted((a, b) => (placeOf(a) === placeOf(b) ? 0 : placeOf(a) - placeOf(b)));
}
