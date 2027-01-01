/** Finds pages in the search file. Runs in the browser of the visitor. */
import type { SearchPage } from './text.ts';

/** A piece of text, and whether it is what someone looked for. */
export interface Piece {
  text: string;
  found: boolean;
}
export interface Found {
  path: string;
  title: string;
  /** The part of the page with the words in it, to show below the title. */
  excerpt: Piece[];
}

const SHOWN = 160;
const BEFORE = 50;

/** Every page that has all the words of `query`, the best ones first. */
export function search(pages: readonly SearchPage[], query: string, limit = 20): Found[] {
  const words = [...new Set(simple(query).text.split(/[^\p{L}\p{N}]+/u).filter(Boolean))];
  if (words.length === 0) return [];
  return pages
    .flatMap((page) => {
      const { title, rest } = prepared(page);
      let score = 0;
      for (const word of words) {
        // Also inside a word, because "fietsenwinkel" is about a "winkel".
        const points = Math.max(4 * pointsOf(title.text, word), 2 * pointsOf(rest[0].text, word), pointsOf(rest[1].text, word));
        if (points === 0) return [];
        score += points;
      }
      // The text of the page says more than the description, when the words are in both.
      const inText = words.some((word) => rest[1].text.includes(word)) || page.description === '';
      const [source, from] = inText ? [rest[1], page.text] as const : [rest[0], page.description] as const;
      return [{ score, found: { path: page.path, title: page.title, excerpt: excerptOf(from, source, words) } }];
    })
    // `sort` keeps the order of pages that are equally good.
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map(({ found }) => found);
}

const ready = new WeakMap<SearchPage, { title: Simple; rest: readonly [Simple, Simple] }>();
/** Once per page, because people search again with every letter they type. */
function prepared(page: SearchPage) {
  const before = ready.get(page);
  if (before) return before;
  const made = { title: simple(page.title), rest: [simple(page.description), simple(page.text)] as const };
  ready.set(page, made);
  return made;
}

/** 3 for a whole word, 2 for the start of one, 1 for somewhere inside. */
function pointsOf(text: string, word: string): number {
  let best = 0;
  for (let at = text.indexOf(word); at >= 0 && best < 3; at = text.indexOf(word, at + word.length)) {
    const starts = !isLetter(text[at - 1]);
    best = Math.max(best, starts ? (isLetter(text[at + word.length]) ? 2 : 3) : 1);
  }
  return best;
}
const isLetter = (one: string | undefined) => one !== undefined && /[\p{L}\p{N}]/u.test(one);

interface Simple {
  text: string;
  /** For each place in `text`: where it was in the original. */
  from: number[];
}

/** Without capitals and accents, so "creme brulee" finds "Crème brûlée". */
function simple(original: string): Simple {
  let text = '';
  const from: number[] = [];
  let at = 0;
  for (const letter of original) {
    const plain = letter.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase().replace('ß', 'ss').replace('ø', 'o').replace('æ', 'ae').replace('œ', 'oe');
    for (let i = 0; i < plain.length; i++) from.push(at);
    text += plain;
    at += letter.length;
  }
  from.push(at);
  return { text, from };
}

function excerptOf(original: string, { text, from }: Simple, words: readonly string[]): Piece[] {
  const first = Math.min(...words.map((word) => text.indexOf(word)).filter((at) => at >= 0));
  let start = Number.isFinite(first) ? Math.max(0, from[first]! - BEFORE) : 0;
  let end = Math.min(original.length, start + SHOWN);
  // Not in the middle of a word, when there is a space nearby.
  if (start > 0) start = after(original.indexOf(' ', start), start, start + 20);
  if (end < original.length) end = after(original.lastIndexOf(' ', end) - 1, end - 20, end);
  // Not in the middle of an emoji either.
  if (isHalf(original, start)) start++;
  if (isHalf(original, end)) end--;

  const marked = new Set<number>();
  for (const word of words) {
    for (let at = text.indexOf(word); at >= 0 && from[at]! < end; at = text.indexOf(word, at + word.length)) {
      for (let i = from[at]!; i < from[at + word.length]!; i++) marked.add(i);
    }
  }
  const pieces: Piece[] = [];
  const add = (piece: string, found: boolean) => {
    const last = pieces.at(-1);
    if (last && last.found === found) last.text += piece;
    else if (piece) pieces.push({ text: piece, found });
  };
  if (start > 0) add('… ', false);
  for (let i = start; i < end; i++) add(original[i]!, marked.has(i));
  if (end < original.length) add(' …', false);
  return pieces;
}
const isHalf = (text: string, at: number) => /[\uDC00-\uDFFF]/.test(text[at] ?? '');
/** One past `at` when that is between the two, and otherwise the edge that it started from. */
const after = (at: number, low: number, high: number) => (at >= low && at < high ? at + 1 : at < low ? high : low);
