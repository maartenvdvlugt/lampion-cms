/**
 * A page in the other languages of the website. Nothing here matters to a website with one.
 *
 * An editor changes a translation the same way as any other part of a page, so saving, undoing
 * and two people at once work the same. Only the path is longer: "in/de/fields.text".
 */
import {
  allTranslations,
  baseOf,
  isIn,
  languagesOf,
  parseFields,
  parseItem,
  slugIn,
  toTranslate,
  withTranslation,
  type Config,
  type Content,
  type ContentType,
  type Draft,
  type Field,
  type Piece,
  type PieceToTranslate,
  type TranslationChanges,
  type Translations,
} from '@lampion-cms/core';
import type { PageProblem, Part, Values } from './content.ts';
import type { Texts } from './texts.ts';

type Stored = Partial<Pick<Content, 'title' | 'searchTitle' | 'slug' | 'description' | 'fields' | 'translations'>> & Partial<Pick<Draft, 'resting'>>;

export const inLanguage = (language: string, path: string): string => `in/${language}/${path}`;
/** "in/de/fields.text" is "fields.text" in "de". Null for a part in the main language. */
export function splitPath(path: string): { language: string; path: string } | null {
  const [first, language, rest] = path.split('/');
  return first === 'in' && language && rest ? { language, path: rest } : null;
}

const othersOf = (config: Config): string[] => languagesOf(config).slice(1);
const TITLE: Field = { kind: 'text', label: '', maxLength: 200 };
const DESCRIPTION: Field = { kind: 'longText', label: '', maxLength: 500 };
const WORDS: Field = { kind: 'text', label: '' };

/** The field to fill in. For a photo or file that is only the text that goes with it. */
export const fieldOf = ({ path, field, only }: Piece): Field =>
  field === null ? (path === 'description' ? DESCRIPTION : TITLE) : only === null ? field : WORDS;
/** What is stored, as the right kind of value. Without `value`: what "nothing" is for this field. */
export const asValue = (field: Field, value?: unknown): unknown =>
  parseFields({ value: field }, value === undefined ? {} : { value }).value.value;

/** Every translation of a page by its path, also the ones that aren't there yet: those are `undefined`. */
export function translatedValues(config: Config, type: ContentType, stored: Stored): Values {
  const values: Record<string, unknown> = {};
  for (const language of othersOf(config)) {
    for (const piece of toTranslate(config, type, stored, language)) {
      values[inLanguage(language, piece.path)] = piece.value === undefined ? undefined : asValue(fieldOf(piece), piece.value);
    }
    const own = allTranslations(stored)[language];
    if (type.amount === 'many' && type.path !== undefined) values[inLanguage(language, 'slug')] = own?.slug ?? '';
    values[inLanguage(language, 'hidden')] = own?.hidden ?? false;
  }
  return values;
}

/** All translations after the edits of an editor. `content` already has the edits in the main language. */
export function withTranslatedEdits(config: Config, type: ContentType, content: Stored, edits: Values): Translations {
  const byLanguage = new Map<string, TranslationChanges & { values: Record<string, unknown> }>();
  for (const [path, value] of Object.entries(edits)) {
    const place = splitPath(path);
    if (place === null) continue;
    const changes = byLanguage.get(place.language) ?? { values: {} };
    byLanguage.set(place.language, changes);
    if (place.path === 'slug') changes.slug = String(value) || null;
    else if (place.path === 'hidden') changes.hidden = value === true;
    else changes.values[place.path] = value;
  }
  let translations = allTranslations(content);
  for (const [language, changes] of byLanguage) {
    translations = withTranslation(config, type, { ...content, translations, resting: {} }, language, changes);
  }
  return translations;
}

export interface TranslatedPart extends Part {
  /** Without "in/de/". */
  piece: string;
}
export interface LanguageState {
  language: string;
  /** What fills the gaps: the main language, or "nl-NL" for "nl-BE". */
  base: string;
  pieces: PieceToTranslate[];
  /** Different from what is on the website. */
  changes: TranslatedPart[];
  /** Whether the saved page, and the one on the website, can be seen in this language. */
  isIn: boolean;
  isLive: boolean;
  hidden: boolean;
  /** The last part of the address, also when it comes from another language. */
  slug: unknown;
  liveSlug: unknown;
  /** Texts that are missing, or older than the original. */
  toDo: number;
  problems: PageProblem[];
}

/** How a page is doing in every other language. Empty on a website with one language. */
export function languageStates(
  config: Config,
  id: string,
  type: ContentType,
  draft: Content,
  live: Content | null,
  values: Values,
  liveValues: Values | null,
): LanguageState[] {
  const inMain = new Set(parseItem(config, id, draft).problems.map(({ path, code }) => `${path} ${code}`));
  return othersOf(config).map((language) => {
    const pieces = toTranslate(config, type, draft, language);
    const parts: TranslatedPart[] = [
      ...pieces.map((piece) => ({ piece: piece.path, field: fieldOf(piece) })),
      ...(inLanguage(language, 'slug') in values ? [{ piece: 'slug', field: WORDS }] : []),
      { piece: 'hidden', field: { kind: 'yesNo', label: '' } as Field },
    ].map((part) => ({ ...part, path: inLanguage(language, part.piece) }));
    const nothing = (piece: string) => (piece === 'slug' ? '' : piece === 'hidden' ? false : undefined);
    const isThere = isIn(config, draft, language);
    const hidden = allTranslations(draft)[language]?.hidden === true;
    return {
      language,
      base: baseOf(config, language) ?? config.site.language,
      pieces,
      // Of a language that is left out, only that goes on the website.
      changes: parts.filter(({ path, piece }) => (!hidden || piece === 'hidden') && JSON.stringify(values[path]) !== JSON.stringify(liveValues ? liveValues[path] : nothing(piece))),
      isIn: isThere,
      isLive: live !== null && isIn(config, live, language),
      hidden,
      slug: slugIn(config, draft, language),
      liveSlug: live && slugIn(config, live, language),
      toDo: hidden ? 0 : pieces.filter(({ state }) => state === 'missing' || state === 'outdated').length,
      problems: isThere ? parseItem(config, id, draft, language).problems.filter(({ path, code }) => !inMain.has(`${path} ${code}`)) : [],
    };
  });
}

/** A translation goes on the website once it has a title. Without one, visitors couldn't see it. */
export const canPublish = ({ changes, isIn: isThere, isLive }: LanguageState): boolean => changes.length > 0 && (isThere || isLive);

/** What a piece is called: "Price list, row 2: Repair". */
export function labelOfPiece(t: Texts, parts: readonly Part[], values: Values, piece: Pick<Piece, 'path' | 'only'>): string {
  const { path, only } = piece;
  if (path === 'title' || path === 'searchTitle' || path === 'description' || path === 'slug') return t.edit[path];
  const [, name, ...rest] = path.split('.');
  const part = parts.find((other) => other.path === `fields.${name}`);
  let field = part?.field;
  let label = field?.label ?? '';
  let value = part && values[part.path];
  while (field?.kind === 'list' && rest.length > 1) {
    const [row, inner] = rest.splice(0, 2);
    const rows = (Array.isArray(value) ? value : []) as Record<string, unknown>[];
    const place = rows.findIndex(({ id }) => id === row);
    field = field.fields[inner!];
    label = `${t.field.inRow(label, place + 1)}: ${field?.label ?? ''}`;
    value = rows[place]?.[inner!];
  }
  return only === null ? label : `${label}: ${only === 'alt' ? t.field.photo : t.field.fileLabel}`;
}
