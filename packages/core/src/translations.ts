/**
 * What differs per language or region.
 *
 * An item is one document for all languages. The main language is in the item itself, and
 * `translations` only holds what is different in the others, by the place where it belongs:
 *
 *   { de: { values: { title: 'Reparaturen', 'fields.prices.tyre.name': 'Reifen' }, … } }
 *
 * So a price that is the same everywhere is stored once, and nobody can forget to change it.
 */
import { uniqueId, type UsedIds } from './blocks.ts';
import type { Config, ContentType } from './config.ts';
import type { Field, Fields } from './fields.ts';
import { baseOf, currencyOf, languagesOf, sameLanguage } from './languages.ts';
import { uploadsIn } from './media.ts';
import { isObject } from './problems.ts';

export interface Translation {
  /** The last part of the address in this language, or null to use the same one. */
  slug: string | null;
  /** By place: "title", "searchTitle", "description", "fields.text" or "fields.prices.<id of the row>.name". */
  values: Record<string, unknown>;
  /** A fingerprint of the original at the time each value was written. Shows what is out of date. */
  madeFrom: Record<string, string>;
  /** The uploaded files that only this language uses. */
  files: string[];
  /** True to leave the item out of this language or region. */
  hidden: boolean;
}
export type Translations = Record<string, Translation>;

/** One thing that can differ per language. */
export interface Piece {
  /** Where it belongs. The same as in `Translation.values`. */
  path: string;
  /** The field it is part of. Null for the title, the title in Google and the description. */
  field: Field | null;
  /** Set when it isn't the whole field, but the text that goes with a photo or file. */
  only: 'alt' | 'label' | null;
}

/** What changes per language: everything, only the text that goes with it, or nothing. */
function differs(field: Field): 'all' | 'words' | 'nothing' {
  if (field.localized !== undefined) return field.localized ? 'all' : 'nothing';
  switch (field.kind) {
    case 'text':
    case 'longText':
    case 'richText':
    case 'link':
      return 'all';
    case 'image':
    case 'file':
    case 'list':
      return 'words';
    default:
      return 'nothing';
  }
}

/** Facts look the same in every language, so visitors don't notice where they come from. */
const FACTS = new Set<Field['kind']>(['number', 'yesNo', 'date', 'dateTime', 'email', 'phone', 'address', 'choice', 'choices', 'related', 'openingHours', 'price']);
const isFact = ({ field, only }: Piece) => field !== null && only === null && FACTS.has(field.kind);

const isEmpty = (value: unknown): boolean =>
  value === undefined ||
  value === null ||
  (typeof value === 'string' && value.trim() === '') ||
  (Array.isArray(value) && value.length === 0);

type Take = (piece: Piece, original: unknown) => unknown;

/** Copies fields, and asks `take` for everything that can differ. Stored data is never trusted. */
function overlay(definitions: Fields, raw: unknown, at: string, take: Take): Record<string, unknown> {
  const stored: Record<string, unknown> = isObject(raw) ? raw : {};
  const result: Record<string, unknown> = { ...stored };
  for (const [name, field] of Object.entries(definitions)) {
    const path = `${at}.${name}`;
    const value = Object.hasOwn(stored, name) ? stored[name] : undefined;
    const how = differs(field);
    if (how === 'nothing') continue;
    if (how === 'all') {
      result[name] = take({ path, field, only: null }, value);
    } else if (field.kind === 'list') {
      if (!Array.isArray(value)) continue;
      const ids: UsedIds = new Map();
      result[name] = value.map((row: unknown, i) => {
        if (!isObject(row)) return row;
        const id = uniqueId(row.id, i, ids);
        return { ...overlay(field.fields, row, `${path}.${id}`, take), id };
      });
    } else if (isObject(value) && value.decorative !== true) {
      const only = field.kind === 'image' ? 'alt' : 'label';
      result[name] = { ...value, [only]: take({ path: `${path}.${only}`, field, only }, value[only]) };
    }
  }
  return result;
}

interface Source {
  title?: unknown;
  searchTitle?: unknown;
  description?: unknown;
  slug?: unknown;
  fields?: unknown;
  translations?: unknown;
  /** Only in a draft. See `settled`. */
  resting?: unknown;
}

/** Every translation, also what visitors can't see. Use this to edit or show a draft. */
export const allTranslations = ({ translations, resting }: Pick<Source, 'translations' | 'resting'>): Translations =>
  ({ ...(isObject(translations) && translations), ...(isObject(resting) && resting) }) as Translations;

const translationIn = (raw: Source, language: string): Record<string, unknown> | undefined => {
  const all = allTranslations(raw);
  const found: unknown = Object.hasOwn(all, language) ? all[language] : undefined;
  return isObject(found) ? found : undefined;
};
const valuesIn = (raw: Source, language: string): Record<string, unknown> => {
  const values = translationIn(raw, language)?.values;
  return isObject(values) ? values : {};
};

/** This language, and the one that fills its gaps. The main language isn't in it. */
const chainOf = (config: Config, language: string): string[] =>
  [language, baseOf(config, language)].filter(
    (one): one is string => one !== undefined && one !== config.site.language,
  );

/** Whether visitors in this language can see the item. */
export function isIn(config: Config, raw: Source, language: string): boolean {
  if (language === config.site.language) return true;
  const own = translationIn(raw, language);
  if (own?.hidden === true) return false;
  const base = baseOf(config, language);
  return base === undefined ? !isEmpty(valuesIn(raw, language).title) : isIn(config, raw, base);
}

/** All that the website says about a language that is left out. */
export const LEFT_OUT: Translation = { slug: null, values: {}, madeFrom: {}, files: [], hidden: true };

/**
 * Keeps apart what visitors can't see: a language that is left out, or that has no title yet.
 *
 * `translations` goes on the website as it is, where everyone can read the whole document, also
 * the parts that no page shows. So those texts stay in `resting`, which only a draft has. For a
 * language that is left out, `translations` only says that.
 */
export function settled(config: Config, all: Translations): { translations: Translations; resting: Translations } {
  const translations: Translations = {};
  const resting: Translations = {};
  for (const [language, one] of Object.entries(all)) {
    if (languagesOf(config).includes(language) && isIn(config, { translations: all }, language)) {
      translations[language] = one;
    } else {
      resting[language] = one;
      if (one.hidden === true) translations[language] = LEFT_OUT;
    }
  }
  return { translations, resting };
}

/** The last part of the address in a language. */
export const slugIn = (config: Config, raw: Source, language: string): unknown =>
  chainOf(config, language)
    .map((one) => translationIn(raw, one)?.slug)
    .find((slug) => slug !== null && slug !== undefined) ?? raw.slug;

export interface InLanguage {
  title: unknown;
  searchTitle: unknown;
  description: unknown;
  fields: unknown;
  /** What is still shown in the main language. */
  untranslated: string[];
}

/** The content of an item in one language, still as it is stored. */
export function contentIn(config: Config, type: ContentType, raw: Source, language: string): InLanguage {
  const { site } = config;
  if (language === site.language) {
    return { title: raw.title, searchTitle: raw.searchTitle, description: raw.description, fields: raw.fields, untranslated: [] };
  }
  const chain = chainOf(config, language).map((one) => valuesIn(raw, one));
  const fromMain = sameLanguage(language, site.language);
  const untranslated: string[] = [];
  const take: Take = (piece, original) => {
    const own = chain.find((values) => Object.hasOwn(values, piece.path));
    const value = own ? own[piece.path] : original;
    if (piece.field?.kind === 'price') {
      const currency = currencyOf(config, language);
      if (isObject(value) && value.currency !== currency) untranslated.push(piece.path);
    } else if (!own && !fromMain && !isFact(piece) && !isEmpty(original)) {
      untranslated.push(piece.path);
    }
    return value;
  };
  return {
    title: take(TITLE, raw.title),
    searchTitle: take(SEARCH_TITLE, raw.searchTitle),
    description: take(DESCRIPTION, raw.description),
    fields: isObject(raw.fields) ? overlay(type.fields, raw.fields, 'fields', take) : raw.fields,
    untranslated,
  };
}
const TITLE: Piece = { path: 'title', field: null, only: null };
const SEARCH_TITLE: Piece = { path: 'searchTitle', field: null, only: null };
const DESCRIPTION: Piece = { path: 'description', field: null, only: null };

export interface PieceToTranslate extends Piece {
  /** What is shown without a translation. */
  original: unknown;
  /** The translation, or undefined when there is none. */
  value: unknown;
  /**
   * - `missing`: visitors see another language, or a price in another currency.
   * - `outdated`: the original changed after this was written.
   * - `same`: nothing was filled in, and that is fine. For a fact, or a region with the same language.
   */
  state: 'done' | 'missing' | 'outdated' | 'same';
}

/** Everything that can differ in a language, in the order of the page. For the screen to translate. */
export function toTranslate(
  config: Config,
  type: ContentType,
  raw: Source,
  language: string,
): PieceToTranslate[] {
  const values = valuesIn(raw, language);
  const madeFrom = translationIn(raw, language)?.madeFrom;
  const base = baseOf(config, language) ?? config.site.language;
  const original = contentIn(config, type, raw, base);
  const { untranslated } = contentIn(config, type, raw, language);
  const found: PieceToTranslate[] = [];
  const take: Take = (piece, from) => {
    const own = Object.hasOwn(values, piece.path);
    const made = isObject(madeFrom) ? madeFrom[piece.path] : undefined;
    // Nothing to translate, unless someone filled in something that is only for this language.
    if (own || !isEmpty(from) || piece.field?.localized) {
      const state = untranslated.includes(piece.path) ? 'missing'
        : !own ? 'same'
        : made === fingerprint(from) ? 'done'
        : 'outdated';
      found.push({ ...piece, original: from, value: own ? values[piece.path] : undefined, state });
    }
    return from;
  };
  take(TITLE, original.title);
  take(SEARCH_TITLE, original.searchTitle);
  take(DESCRIPTION, original.description);
  overlay(type.fields, original.fields, 'fields', take);
  return found;
}

export interface TranslationChanges {
  slug?: string | null;
  hidden?: boolean;
  /**
   * By place. `undefined` removes a translation, so the original is shown again. Saving the
   * same value again says that it is still right, after the original changed.
   */
  values?: Readonly<Record<string, unknown>>;
}

/** The translations of an item after a change in one language, ready for `changedDraft`. */
export function withTranslation(
  config: Config,
  type: ContentType,
  raw: Source,
  language: string,
  changes: TranslationChanges,
): Translations {
  if (language === config.site.language || !languagesOf(config).includes(language)) {
    throw new Error(`"${language}" isn't one of otherLanguages in lampion.config.ts.`);
  }
  const all = allTranslations(raw);
  const old = all[language];
  const values = { ...old?.values };
  const madeFrom = { ...old?.madeFrom };
  const originals = new Map(
    toTranslate(config, type, raw, language).map(({ path, original }) => [path, original]),
  );
  for (const [path, value] of Object.entries(changes.values ?? {})) {
    if (value === undefined) {
      delete values[path];
      delete madeFrom[path];
    } else {
      values[path] = value;
      madeFrom[path] = fingerprint(originals.get(path));
    }
  }
  return {
    ...all,
    [language]: {
      slug: changes.slug === undefined ? (old?.slug ?? null) : changes.slug,
      values,
      madeFrom,
      files: [...new Set(uploadsIn(values).map((upload) => upload.path))].sort(),
      hidden: changes.hidden ?? old?.hidden ?? false,
    },
  };
}

/** The same text for the same value. Firestore doesn't keep the order of names, so they are sorted. */
const stable = (value: unknown): string =>
  JSON.stringify(value, (_, part: unknown) =>
    isObject(part) ? Object.fromEntries(Object.entries(part).sort(([a], [b]) => (a < b ? -1 : 1))) : part,
  ) ?? '';
export const isSame = (a: unknown, b: unknown): boolean => stable(a) === stable(b);

/** Short, and only to notice a change. Not for security. */
export function fingerprint(value: unknown): string {
  let hash = 0x811c9dc5;
  for (const letter of isEmpty(value) ? '' : stable(value)) {
    hash = Math.imul(hash ^ letter.codePointAt(0)!, 0x01000193);
  }
  return (hash >>> 0).toString(36);
}
