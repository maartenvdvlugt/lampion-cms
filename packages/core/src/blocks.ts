/**
 * Our own format for rich text. It is plain data, never HTML, and it doesn't
 * know which editor made it.
 *
 * Firestore can't store a list directly inside a list. That is why a list item
 * is an object with `text`, and not just the text.
 */
import { parseImage, type Image } from './media.ts';
import { safeLink } from './links.ts';
import { isObject, type Parsed, type Problem } from './problems.ts';

/** A piece of text with one look. "Hello **you**" is two pieces. */
export interface TextPiece {
  text: string;
  bold?: true;
  italic?: true;
  link?: string;
}

export type TextPart =
  | { type: 'paragraph'; text: TextPiece[] }
  /** Level 1 is the title of the page, so text starts at 2. */
  | { type: 'heading'; level: 2 | 3; text: TextPiece[] }
  | { type: 'list'; style: 'bullet' | 'number'; items: { text: TextPiece[] }[] };

export type Block = { id: string } & (
  | { type: 'text'; parts: TextPart[] }
  | { type: 'image'; image: Image | null; caption: string }
  | { type: 'quote'; text: string; source: string }
  /** Without a link it isn't finished. It can't be published then, and a website leaves it out. */
  | { type: 'button'; label: string; link: string | null }
);

const string = (value: unknown, path: string, problems: Problem[]): string => {
  if (typeof value === 'string') return value;
  if (value !== undefined && value !== null) problems.push({ path, code: 'wrong-kind' });
  return '';
};

const list = (value: unknown, path: string, problems: Problem[]): unknown[] => {
  if (Array.isArray(value)) return value;
  if (value !== undefined && value !== null) problems.push({ path, code: 'wrong-kind' });
  return [];
};

function parseText(raw: unknown, path: string, problems: Problem[]): TextPiece[] {
  const pieces: TextPiece[] = [];
  list(raw, path, problems).forEach((item, i) => {
    const at = `${path}.${i}`;
    if (!isObject(item) || typeof item.text !== 'string') {
      problems.push({ path: at, code: 'wrong-kind' });
      return;
    }
    if (item.text === '') return;
    const piece: TextPiece = { text: item.text };
    if (item.bold === true) piece.bold = true;
    if (item.italic === true) piece.italic = true;
    if (item.link !== undefined && item.link !== null) {
      // The words stay readable, only the unsafe link goes.
      const link = safeLink(item.link);
      if (link === null) problems.push({ path: `${at}.link`, code: 'bad-link' });
      else piece.link = link;
    }
    pieces.push(piece);
  });
  return pieces;
}

function parseParts(raw: unknown, path: string, problems: Problem[]): TextPart[] {
  const parts: TextPart[] = [];
  list(raw, path, problems).forEach((part, i) => {
    const at = `${path}.${i}`;
    if (isObject(part)) {
      if (part.type === 'paragraph') {
        parts.push({ type: 'paragraph', text: parseText(part.text, `${at}.text`, problems) });
        return;
      }
      if (part.type === 'heading') {
        if (part.level !== 2 && part.level !== 3) {
          problems.push({ path: `${at}.level`, code: 'wrong-kind' });
        }
        const text = parseText(part.text, `${at}.text`, problems);
        parts.push({ type: 'heading', level: part.level === 3 ? 3 : 2, text });
        return;
      }
      if (part.type === 'list') {
        const items = list(part.items, `${at}.items`, problems).map((item, n) => ({
          text: parseText(isObject(item) ? item.text : item, `${at}.items.${n}.text`, problems),
        }));
        parts.push({ type: 'list', style: part.style === 'number' ? 'number' : 'bullet', items });
        return;
      }
    }
    problems.push({ path: at, code: 'wrong-kind' });
  });
  return parts;
}

/** Keeps every usable block. One broken block never takes the rest of the page down. */
export function parseBlocks(raw: unknown, path = ''): Parsed<Block[]> {
  const problems: Problem[] = [];
  const value: Block[] = [];
  const ids: UsedIds = new Map();

  list(raw, path, problems).forEach((block, i) => {
    const at = path === '' ? `${i}` : `${path}.${i}`;
    if (!isObject(block)) {
      problems.push({ path: at, code: 'wrong-kind' });
      return;
    }
    const id = uniqueId(block.id, i, ids);
    switch (block.type) {
      case 'text':
        value.push({ id, type: 'text', parts: parseParts(block.parts, `${at}.parts`, problems) });
        return;
      case 'image': {
        const image = parseImage(block.image, `${at}.image`, problems);
        const caption = string(block.caption, `${at}.caption`, problems);
        value.push({ id, type: 'image', image, caption });
        return;
      }
      case 'quote': {
        const text = string(block.text, `${at}.text`, problems);
        if (text.trim() === '') problems.push({ path: `${at}.text`, code: 'required' });
        value.push({ id, type: 'quote', text, source: string(block.source, `${at}.source`, problems) });
        return;
      }
      case 'button': {
        const label = string(block.label, `${at}.label`, problems);
        if (label.trim() === '') problems.push({ path: `${at}.label`, code: 'required' });
        const link = safeLink(block.link);
        if (link === null) problems.push({ path: `${at}.link`, code: 'bad-link' });
        value.push({ id, type: 'button', label, link });
        return;
      }
      default:
        problems.push({ path: `${at}.type`, code: 'wrong-kind' });
    }
  });
  return { value, problems };
}

/** The ids so far, each with the number that its next copy gets. Without it, many equal ids are very slow. */
export type UsedIds = Map<string, number>;

/** Ids tell the admin which block moved and which one changed. */
export function uniqueId(raw: unknown, index: number, used: UsedIds): string {
  const wanted = typeof raw === 'string' && /^[A-Za-z0-9_-]{1,40}$/.test(raw) ? raw : `part-${index + 1}`;
  let id = wanted;
  let copy = used.get(wanted) ?? 2;
  while (used.has(id)) id = `${wanted}-${copy++}`;
  used.set(wanted, copy);
  if (id !== wanted) used.set(id, 2);
  return id;
}

/** True when there is nothing a visitor could see. */
export const isEmptyText = (blocks: Block[]): boolean =>
  !blocks.some((block) => {
    if (block.type === 'image') return block.image !== null;
    if (block.type === 'text') {
      return block.parts.some((part) =>
        (part.type === 'list' ? part.items.flatMap((item) => item.text) : part.text).some(
          (piece) => piece.text.trim() !== '',
        ),
      );
    }
    return (block.type === 'quote' ? block.text : block.label).trim() !== '';
  });
