/** What the screens need to know about a page. No React and no Firebase, so it is easy to test. */
import {
  allTranslations,
  type Address,
  audienceOfUpload,
  isSlug,
  uploadsIn,
  parseFields,
  parseItem,
  pathIn,
  type Block,
  type Config,
  type Content,
  type Draft,
  type Field,
  type Problem,
  type TextPiece,
  type Day,
  type Download,
  type Image,
  type Link,
  type Price,
} from '@lampion-cms/core';
import { canPublish, languageStates, translatedValues, withTranslatedEdits, type LanguageState } from './translating.ts';
import { dateAndTime, dayOf, weekday, type Texts } from './texts.ts';

/** One thing an editor can change. `path` is the same as in a `Problem`: "fields.hours". */
export interface Part {
  path: string;
  field: Field;
}
export type Values = Readonly<Record<string, unknown>>;
type Editable = Pick<Content, 'description' | 'fields'> & Partial<Pick<Content, 'title' | 'searchTitle' | 'slug' | 'audience' | 'translations'>> & Partial<Pick<Draft, 'resting'>>;

/** Where a piece of content is. For a fixed page, both are the name of its type. */
export interface Place {
  id: string;
  type: string;
}
export const isFixed = ({ id, type }: Place): boolean => id === type;
/** What can be wrong, with one thing that only the admin can see. */
export type PageProblem = Omit<Problem, 'code'> & { code: Problem['code'] | 'slug-taken' };

/** The security rules refuse a longer one. */
export const MAX_DESCRIPTION = 500;
/** The labels and hints of these come from the language of the admin. See `labelOf`. */
const titleOf = (label = ''): Part => ({ path: 'title', field: { kind: 'text', label, maxLength: 200 } });
const SLUG: Part = { path: 'slug', field: { kind: 'text', label: '' } };
const SEARCH_TITLE: Part = { path: 'searchTitle', field: { kind: 'text', label: '', maxLength: 200 } };
const DESCRIPTION: Part = { path: 'description', field: { kind: 'longText', label: '', maxLength: MAX_DESCRIPTION } };
/** Who may see it. Only on a website where visitors can log in. */
export const AUDIENCE: Part = { path: 'audience', field: { kind: 'choice', label: '', options: { public: '', members: '' } } };
/** What belongs to the address and to search engines, and not to the text on the page. */
export const isForGoogle = ({ path }: Part): boolean => path === 'slug' || path === 'searchTitle' || path === 'description';

const namesOf = (config: Config, amount: 'one' | 'many'): string[] =>
  Object.keys(config.types).filter((name) => config.types[name]?.amount === amount);
/** Fixed pages, in the order of the config. */
export const pagesOf = (config: Config): string[] => namesOf(config, 'one');
/** Lists, such as news or products. */
export const listsOf = (config: Config): string[] => namesOf(config, 'many');
/** The list that a page is about, such as "/news" and "/news/:slug". */
export const listOn = (config: Config, page: string): string | undefined => {
  const path = config.types[page]?.path;
  return path === undefined ? undefined : listsOf(config).find((name) => config.types[name]?.path === `${path.replace(/\/$/, '')}/:slug`);
};

/** The address on the website, without the domain. Null when it has none, or not yet. */
export function pathOf(config: Config, name: string, slug: unknown, language = config.site.language): string | null {
  const type = config.types[name];
  if (type === undefined || (type.amount === 'many' && !isSlug(slug))) return null;
  return pathIn(config, type, language, typeof slug === 'string' ? slug : null);
}

const fieldsOf = (config: Config, type: string) => config.types[type]?.fields ?? {};

export function partsOf(config: Config, type: string): Part[] {
  const isItem = config.types[type]?.amount === 'many';
  const hasPath = config.types[type]?.path !== undefined;
  return [
    ...(isItem ? [titleOf(config.types[type]?.titleLabel)] : []),
    ...Object.entries(fieldsOf(config, type)).map(([key, field]) => ({ path: `fields.${key}`, field })),
    ...(config.visitors ? [AUDIENCE] : []),
    ...(isItem && hasPath ? [SLUG] : []),
    ...(hasPath ? [SEARCH_TITLE, DESCRIPTION] : []),
  ];
}

/** All parts of a stored page with a value of the right kind, also when something is missing. */
export function valuesOf(config: Config, type: string, stored: Editable | null): Values {
  const fields = parseFields(fieldsOf(config, type), stored?.fields ?? {}).value;
  return {
    ...(config.types[type]?.amount === 'many' && { title: stored?.title ?? '', slug: stored?.slug ?? '' }),
    ...Object.fromEntries(Object.entries(fields).map(([key, value]) => [`fields.${key}`, value])),
    searchTitle: stored?.searchTitle ?? '',
    description: stored?.description ?? '',
    ...(config.visitors && { audience: stored?.audience ?? config.types[type]?.audience ?? 'public' }),
    ...(config.types[type] && translatedValues(config, config.types[type], stored ?? {})),
  };
}

/** Puts edits into a stored page, in every language. */
export function withAllEdits(config: Config, name: string, stored: Editable | null, edits: Values): Editable {
  const content = withEdits(stored, edits);
  const type = config.types[name];
  if (!type) return content;
  const title = type.amount === 'one' ? type.label : '';
  const translations = withTranslatedEdits(config, type, { title, ...stored, ...content }, edits);
  // All of them together. Saving keeps apart what visitors can't see.
  return { ...content, translations, resting: {} };
}

/** Puts edits in the main language into a stored page. Keeps stored fields that this config doesn't know. */
export function withEdits(stored: Editable | null, edits: Values): Editable {
  const fields: Record<string, unknown> = { ...stored?.fields };
  for (const [path, value] of Object.entries(edits)) {
    if (path.startsWith('fields.')) fields[path.slice('fields.'.length)] = value;
  }
  return {
    fields,
    description: String(edits.description ?? stored?.description ?? ''),
    ...('searchTitle' in edits && { searchTitle: String(edits.searchTitle) }),
    ...('title' in edits && { title: String(edits.title) }),
    ...('audience' in edits && { audience: String(edits.audience) }),
    ...('slug' in edits && { slug: String(edits.slug) || null }),
  };
}

/** Both values must come from `valuesOf`, which always puts names in the same order. */
export const same = (a: unknown, b: unknown): boolean => JSON.stringify(a) === JSON.stringify(b);

export const changedParts = (parts: Part[], before: Values, after: Values): Part[] =>
  parts.filter(({ path }) => !same(before[path], after[path]));

/** What is different from the website, in every language. */
export interface Changes {
  /** In the main language. */
  changes: Part[];
  /** The other languages. Empty on a website with one. */
  languages: LanguageState[];
  /** How many changes can be published, in all languages together. */
  toPublish: number;
}
export function changesOf(config: Config, { id, type }: Place, draft: Content, live: Content | null): Changes {
  const values = valuesOf(config, type, draft);
  const liveValues = live && valuesOf(config, type, live);
  const changes = changedParts(partsOf(config, type), liveValues ?? valuesOf(config, type, null), values);
  const languages = languageStates(config, id, config.types[type]!, draft, live, values, liveValues);
  const toPublish = languages.filter(canPublish).reduce((sum, { changes: inLanguage }) => sum + inLanguage.length, changes.length);
  return { changes, languages, toPublish };
}

/** Everything that has to be solved before this can be published. */
export function problemsIn(config: Config, id: string, draft: Content, language?: string): Problem[] {
  const { item, problems } = parseItem(config, id, draft, language);
  if (item !== null || problems[0]?.code !== 'bad-slug') return problems;
  // Without an address nothing else is checked. An editor wants to see everything at once.
  const others = parseItem(config, id, { ...draft, slug: 'x' }).problems;
  // The address follows from the title, so an empty title is the only thing to solve.
  return draft.title.trim() === '' ? others : [...others, ...problems];
}

/**
 * Uploads that everyone can open, in something that isn't for everyone. A file keeps the audience
 * that it was uploaded for.
 */
export const hasOpenFiles = ({ audience, fields, ...all }: Pick<Content, 'audience' | 'fields' | 'translations'> & Partial<Pick<Draft, 'resting'>>): boolean =>
  audience !== 'public' && uploadsIn([fields, allTranslations(all)]).some(({ path }) => audienceOfUpload(path) === 'public');

/** The developer names the fields in the config. Lampion itself names the rest. */
export const labelOf = (t: Texts, { path, field }: Part): string =>
  field.label || (path === 'title' || path === 'slug' || path === 'searchTitle' || path === 'description' || path === 'audience' ? t.edit[path] : '');
export const hintOf = (t: Texts, { path, field }: Part): string | undefined =>
  path === 'searchTitle' ? t.edit.searchTitleHint : path === 'description' ? t.edit.descriptionHint : path === 'slug' ? t.edit.slugHint : path === 'audience' ? t.edit.audienceHint : field.hint;

/** "Price list, row 2: Price is empty." */
export function explain(t: Texts, parts: Part[], problem: PageProblem): string {
  const say = t.problem.in[problem.code] ?? t.problem.other;
  const part = partOf(parts, problem);
  if (part === undefined) return say(t.problem.page);
  const [first, second] = problem.path.slice(part.path.length + 1).split('.');
  if (part.field.kind === 'openingHours' && first) return say(weekday(t, first as Day));
  if (part.field.kind === 'list' && first) {
    const inner = second === undefined ? undefined : part.field.fields[second];
    return t.problem.inRow(part.field.label, Number(first) + 1, say(inner?.label ?? t.problem.thisRow));
  }
  if (part.field.kind === 'address' && (first === 'city' || first === 'country')) return say(t.field.address[first]);
  if (part.field.kind === 'richText' && first && second) {
    const names: Record<string, string> = { text: t.block.quote, label: t.block.label };
    const problemText = second === 'link' ? t.problem.noLink(t.block.link) : say(names[second] ?? t.problem.thisPart);
    return t.problem.inPart(part.field.label, Number(first) + 1, problemText);
  }
  return say(labelOf(t, part));
}

export const partOf = (parts: Part[], problem: PageProblem): Part | undefined =>
  parts.find(({ path }) => problem.path === path || problem.path.startsWith(`${path}.`));

/** A long text in plain words, to compare two versions. Shows where links go, because that can change too. */
export const wordsOf = (blocks: Block[]): string =>
  blocks
    .map((block) => {
      if (block.type === 'quote') return `“${block.text}” ${block.source}`.trim();
      if (block.type === 'button') return withLink(block.label, block.link);
      if (block.type === 'image') return [block.image?.alt, block.caption].filter(Boolean).join('\n');
      const line = (text: TextPiece[]) => text.map((piece) => withLink(piece.text, piece.link)).join('');
      return block.parts
        .map((part) => (part.type === 'list' ? part.items.map((item) => `• ${line(item.text)}`).join('\n') : line(part.text)))
        .join('\n');
    })
    .join('\n');
const withLink = (text: string, link: string | null | undefined) => (link ? `${text} (${link})` : text);

/** A simple value the way people write it. Empty when there is nothing. */
export function inWords(t: Texts, field: Field, value: unknown): string {
  if (value === null || value === undefined) return '';
  switch (field.kind) {
    case 'number':
      return new Intl.NumberFormat(t.locale, { maximumFractionDigits: 10 }).format(value as number);
    case 'price': {
      const { amount, currency } = value as Price;
      return new Intl.NumberFormat(t.locale, { style: 'currency', currency }).format(amount);
    }
    case 'yesNo':
      return value ? t.field.yes : t.field.no;
    case 'date':
      return dayOf(t, new Date(`${value as string}T00:00:00`));
    case 'dateTime':
      return dateAndTime(t, value as string);
    case 'address': {
      const { street, postalCode, city } = value as Address;
      return [...street.split('\n'), `${postalCode} ${city}`.trim()].filter((line) => line !== '').join(', ');
    }
    case 'choice':
      if (field === AUDIENCE.field) return t.edit.audiences[value as 'members'] ?? String(value);
      return field.options[value as string] ?? '';
    case 'choices':
      return (value as string[]).map((one) => field.options[one] ?? '').filter(Boolean).join(', ');
    // The names are in the database. `RelatedNames` shows them.
    case 'related':
      return (value as unknown[]).length > 0 ? t.field.chosen((value as unknown[]).length) : '';
    case 'link': {
      const { label, href } = value as Link;
      return withLink(label, href);
    }
    case 'file':
      return (value as Download).label;
    case 'image':
      return (value as Image).alt || t.field.photoUnknown;
    default:
      return String(value);
  }
}

/** Where two texts differ, in whole words: what is the same before, what changed, the same after. */
export function difference(before: string, after: string) {
  const a = before.split(/(\s+)/);
  const b = after.split(/(\s+)/);
  let start = 0;
  while (start < a.length && start < b.length && a[start] === b[start]) start++;
  let end = 0;
  while (end < a.length - start && end < b.length - start && a.at(-1 - end) === b.at(-1 - end)) end++;
  const cut = (words: string[]) => ({
    start: words.slice(0, start).join(''),
    changed: words.slice(start, words.length - end).join(''),
    end: words.slice(words.length - end).join(''),
  });
  return { before: cut(a), after: cut(b) };
}
