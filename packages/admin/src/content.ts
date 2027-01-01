/** What the screens need to know about a page. No React and no Firebase, so it is easy to test. */
import {
  parseFields,
  parseItem,
  type Block,
  type Config,
  type Content,
  type Field,
  type Problem,
  type TextPiece,
  type Day,
} from '@lampion-cms/core';
import { weekday, type Texts } from './texts.ts';

/** One thing an editor can change. `path` is the same as in a `Problem`: "fields.hours". */
export interface Part {
  path: string;
  field: Field;
}
export type Values = Readonly<Record<string, unknown>>;
type Editable = Pick<Content, 'description' | 'fields'>;

/** The security rules refuse a longer one. */
export const MAX_DESCRIPTION = 500;
/** Its label and hint come from the language of the admin. See `labelOf`. */
const DESCRIPTION: Field = { kind: 'longText', label: '' };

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

/** The developer names the fields in the config. Lampion itself names the rest. */
export const labelOf = (t: Texts, { path, field }: Part): string =>
  path === 'description' ? t.edit.description : field.label;
export const hintOf = (t: Texts, { path, field }: Part): string | undefined =>
  path === 'description' ? t.edit.descriptionHint : field.hint;

/** "Price list, row 2: Price is empty." */
export function explain(t: Texts, parts: Part[], problem: Problem): string {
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

export const partOf = (parts: Part[], problem: Problem): Part | undefined =>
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
