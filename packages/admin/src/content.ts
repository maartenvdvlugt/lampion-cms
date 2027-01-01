/** What the screens need to know about a page. No React and no Firebase, so it is easy to test. */
import {
  parseFields,
  parseItem,
  type Config,
  type Content,
  type Field,
  type Problem,
  type ProblemCode,
} from '@lampion-cms/core';

/** One thing an editor can change. `path` is the same as in a `Problem`: "fields.hours". */
export interface Part {
  path: string;
  field: Field;
}
export type Values = Readonly<Record<string, unknown>>;
type Editable = Pick<Content, 'description' | 'fields'>;

/** The security rules refuse a longer one. */
export const MAX_DESCRIPTION = 500;
const DESCRIPTION: Field = {
  kind: 'longText',
  label: 'Description in Google',
  hint: 'One or two sentences that tell people what they’ll find here.',
};

/** Fixed pages, in the order of the config. */
export const pagesOf = (config: Config): string[] =>
  Object.keys(config.types).filter((name) => config.types[name]?.amount === 'one');

const fieldsOf = (config: Config, name: string) => config.types[name]?.fields ?? {};

export const partsOf = (config: Config, name: string): Part[] => [
  ...Object.entries(fieldsOf(config, name)).map(([key, field]) => ({ path: `fields.${key}`, field })),
  { path: 'description', field: DESCRIPTION },
];

/** All parts of a stored page with a value of the right kind, also when something is missing. */
export function valuesOf(config: Config, name: string, stored: Editable | null): Values {
  const fields = parseFields(fieldsOf(config, name), stored?.fields ?? {}).value;
  return {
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
  return { fields, description: String(edits.description ?? stored?.description ?? '') };
}

/** Both values must come from `valuesOf`, which always puts names in the same order. */
export const same = (a: unknown, b: unknown): boolean => JSON.stringify(a) === JSON.stringify(b);

export const changedParts = (parts: Part[], before: Values, after: Values): Part[] =>
  parts.filter(({ path }) => !same(before[path], after[path]));

/** Everything that has to be solved before this can be published. */
export const problemsIn = (config: Config, id: string, draft: Content): Problem[] =>
  parseItem(config, id, draft).problems;

const WORDS: Partial<Record<ProblemCode, string>> = {
  required: 'is empty',
  'too-long': 'is too long',
  'bad-email': 'isn’t a complete email address',
  'bad-phone': 'can only have numbers and + ( ) - . /',
  'bad-link': 'has a link that doesn’t work',
  'bad-image': 'has a photo that can’t be used',
  'closes-before-opening': 'closes before it opens',
  'file-not-visible': 'has a file that visitors can’t see',
};

/** "Price list, row 2: Price is empty". Falls back to words that are always true. */
export function explain(parts: Part[], problem: Problem): string {
  const part = partOf(parts, problem);
  const says = WORDS[problem.code] ?? 'can’t be used. Ask the person who made your website';
  if (part === undefined) return `This page ${says}.`;
  const [first, second] = problem.path.slice(part.path.length + 1).split('.');
  if (part.field.kind === 'openingHours' && first) {
    return `${first[0]?.toUpperCase()}${first.slice(1)} ${says}.`;
  }
  if (part.field.kind === 'list' && first) {
    const inner = second === undefined ? undefined : part.field.fields[second];
    return `${part.field.label}, row ${Number(first) + 1}: ${inner?.label ?? 'this row'} ${says}.`;
  }
  return `${part.field.label} ${says}.`;
}

export const partOf = (parts: Part[], problem: Problem): Part | undefined =>
  parts.find(({ path }) => problem.path === path || problem.path.startsWith(`${path}.`));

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
