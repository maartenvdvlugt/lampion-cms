/** Collects the words of an item. */
import type { Block, Config, Field, Fields, Item, TextPiece } from '@lampion-cms/core';

/** One page in the search file. Short names, because the visitor downloads it. */
export interface SearchPage {
  path: string;
  title: string;
  description: string;
  text: string;
}

/** What to put in the search file for this item. Null when it has no address of its own. */
export function searchText(config: Config, item: Item): SearchPage | null {
  const type = config.types[item.type];
  if (!type || item.path === null) return null;
  const words = wordsOf(type.fields, item.fields as Record<string, unknown>);
  return {
    path: item.path,
    title: item.title,
    description: item.description,
    text: words.map((text) => text.replace(/\s+/g, ' ').trim()).filter(Boolean).join(' · '),
  };
}

const wordsOf = (fields: Fields, values: Record<string, unknown>): string[] =>
  Object.entries(fields).flatMap(([name, field]) => wordsIn(field, values[name]));

/** `value` comes from `parseItem`, so it has the right shape for its field. */
function wordsIn(field: Field, value: unknown): string[] {
  if (value === null || value === undefined) return [];
  switch (field.kind) {
    case 'text':
    case 'longText':
    case 'email':
    case 'phone':
      return [value as string];
    case 'richText':
      return (value as Block[]).flatMap(wordsInBlock);
    case 'list':
      return (value as Record<string, unknown>[]).flatMap((row) => wordsOf(field.fields, row));
    case 'address': {
      const { street, postalCode, city } = value as { street: string; postalCode: string; city: string };
      return [street, postalCode, city];
    }
    case 'file':
      return [(value as { label: string }).label];
    default:
      // Dates, prices and the like are written differently on each website, so nobody would find them.
      return [];
  }
}

const join = (pieces: readonly TextPiece[]) => pieces.map(({ text }) => text).join('');

function wordsInBlock(block: Block): string[] {
  switch (block.type) {
    case 'text':
      return block.parts.flatMap((part) => (part.type === 'list' ? part.items.map(({ text }) => join(text)) : [join(part.text)]));
    case 'quote':
      return [block.text, block.source];
    case 'image':
      return [block.caption];
    case 'button':
      return [block.label];
  }
}
