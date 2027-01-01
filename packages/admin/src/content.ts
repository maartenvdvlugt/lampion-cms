/** What the screens need to know about a page. No React and no Firebase, so it is easy to test. */
import {
  type Address,
  isSlug,
  parseFields,
  parseItem,
  type Block,
  type Config,
  type Content,
  type Field,
  type Problem,
  type TextPiece,
  type Day,
  type Download,
  type Image,
  type Link,
  type Price,
} from '@lampion-cms/core';
import { dateAndTime, dayOf, weekday, type Texts } from './texts.ts';

/** One thing an editor can change. `path` is the same as in a `Problem`: "fields.hours". */
export interface Part {
  path: string;
  field: Field;
}
export type Values = Readonly<Record<string, unknown>>;
type Editable = Pick<Content, 'description' | 'fields'> & Partial<Pick<Content, 'title' | 'slug'>>;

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
const DESCRIPTION: Part = { path: 'description', field: { kind: 'longText', label: '', maxLength: MAX_DESCRIPTION } };
/** What belongs to the address and to search engines, and not to the text on the page. */
export const isForGoogle = ({ path }: Part): boolean => path === 'slug' || path === 'description';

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
export function pathOf(config: Config, type: string, slug: unknown): string | null {
  const { path, amount } = config.types[type] ?? {};
  if (path === undefined) return null;
  if (amount !== 'many') return path;
  return isSlug(slug) ? path.replace(':slug', slug) : null;
}

const fieldsOf = (config: Config, type: string) => config.types[type]?.fields ?? {};

export function partsOf(config: Config, type: string): Part[] {
  const isItem = config.types[type]?.amount === 'many';
  const hasPath = config.types[type]?.path !== undefined;
  return [
    ...(isItem ? [titleOf(config.types[type]?.titleLabel)] : []),
    ...Object.entries(fieldsOf(config, type)).map(([key, field]) => ({ path: `fields.${key}`, field })),
    ...(isItem && hasPath ? [SLUG] : []),
    ...(hasPath ? [DESCRIPTION] : []),
  ];
}

/** All parts of a stored page with a value of the right kind, also when something is missing. */
export function valuesOf(config: Config, type: string, stored: Editable | null): Values {
  const fields = parseFields(fieldsOf(config, type), stored?.fields ?? {}).value;
  return {
    ...(config.types[type]?.amount === 'many' && { title: stored?.title ?? '', slug: stored?.slug ?? '' }),
    ...Object.fromEntries(Object.entries(fields).map(([key, value]) => [`fields.${key}`, value])),
    description: stored?.description ?? '',
  };
}

/** Puts edits into a stored page. Keeps stored fields that this config doesn't know. */
export function withEdits(stored: Editable | null, edits: Values): Editable {
  const fields: Record<string, unknown> = { ...stored?.fields };
  for (const [path, value] of Object.entries(edits)) {
    if (path.startsWith('fields.')) fields[path.slice('fields.'.length)] = value;
  }
  return {
    fields,
    description: String(edits.description ?? stored?.description ?? ''),
    ...('title' in edits && { title: String(edits.title) }),
    ...('slug' in edits && { slug: String(edits.slug) || null }),
  };
}

/** Both values must come from `valuesOf`, which always puts names in the same order. */
export const same = (a: unknown, b: unknown): boolean => JSON.stringify(a) === JSON.stringify(b);

export const changedParts = (parts: Part[], before: Values, after: Values): Part[] =>
  parts.filter(({ path }) => !same(before[path], after[path]));

/** Everything that has to be solved before this can be published. */
export function problemsIn(config: Config, id: string, draft: Content): Problem[] {
  const { item, problems } = parseItem(config, id, draft);
  if (item !== null || problems[0]?.code !== 'bad-slug') return problems;
  // Without an address nothing else is checked. An editor wants to see everything at once.
  const others = parseItem(config, id, { ...draft, slug: 'x' }).problems;
  // The address follows from the title, so an empty title is the only thing to solve.
  return draft.title.trim() === '' ? others : [...others, ...problems];
}

/** The developer names the fields in the config. Lampion itself names the rest. */
export const labelOf = (t: Texts, { path, field }: Part): string =>
  field.label || (path === 'title' || path === 'slug' || path === 'description' ? t.edit[path] : '');
export const hintOf = (t: Texts, { path, field }: Part): string | undefined =>
  path === 'description' ? t.edit.descriptionHint : path === 'slug' ? t.edit.slugHint : field.hint;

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
      return field.options[value as string] ?? '';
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
