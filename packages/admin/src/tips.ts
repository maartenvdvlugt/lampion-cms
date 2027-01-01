/**
 * Tips that help every visitor, such as people who listen to a page instead of reading it.
 *
 * Simple rules about the content, without React and Firebase. A tip never blocks publishing.
 * No tips doesn't mean that a website is accessible: its design and code count too. What is
 * checked, and why, is in docs/accessibility.md.
 */
import {
  baseOf,
  isIn,
  languagesOf,
  toTranslate,
  type Block,
  type Config,
  type Content,
  type Download,
  type Field,
  type Image,
  type Link,
  type TextPart,
  type TextPiece,
} from '@lampion-cms/core';
import { isForGoogle, partsOf, valuesOf } from './content.ts';
import { asValue, fieldOf, inLanguage } from './translating.ts';

export type TipCode =
  | 'no-alt'
  | 'alt-is-file-name'
  | 'starts-with-small-heading'
  | 'bold-as-heading'
  | 'capitals'
  | 'long-text'
  | 'vague-link'
  | 'address-as-link'
  | 'link-without-words'
  | 'not-translated';

export interface Tip {
  code: TipCode;
  /** The part to change, the same as in the editor: "fields.text", or "in/nl/fields.text". */
  path: string;
  /** The row of a list or the part of a long text that it is about. */
  inside: { kind: 'row' | 'part'; id: string; place: number } | null;
  /** The words that it is about. Can be long. */
  words: string;
  /** How many texts. Only for `not-translated`, which is one tip for a whole language. */
  count: number;
}
/** The same for the same tip, also after something else on the page changed. */
export const keyOf = ({ code, path, inside, words }: Tip): string => [code, path, inside?.id, words].join('\n');

/** How many of the tips for the page on the website are gone from the draft. */
export function solvedIn(live: readonly Tip[], draft: readonly Tip[]): number {
  const left = new Set(draft.map(keyOf));
  return live.filter((tip) => !left.has(keyOf(tip))).length;
}

type Found = (code: TipCode, words?: string, inside?: Tip['inside']) => void;
type Stored = Partial<Pick<Content, 'title' | 'searchTitle' | 'slug' | 'description' | 'fields' | 'translations'>>;

/** All tips for a page or item, in the order of the page. Other languages come last. */
export function tipsIn(config: Config, name: string, stored: Stored): Tip[] {
  const type = config.types[name];
  if (type === undefined) return [];
  const tips = new Map<string, Tip>();
  const add = (tip: Tip) => tips.set(keyOf(tip), tip);
  const at = (path: string): Found => (code, words = '', inside = null) => add({ code, path, inside, words: words.trim(), count: 1 });

  const values = valuesOf(config, name, { description: '', fields: {}, ...stored });
  const [main = '', ...others] = languagesOf(config);
  for (const part of partsOf(config, name)) {
    if (!isForGoogle(part)) lookAt(part.field, values[part.path], main, at(part.path));
  }
  for (const language of others) {
    // Visitors can't see it in this language, so there is nothing to improve yet.
    if (!isIn(config, stored, language)) continue;
    const pieces = toTranslate(config, type, stored, language);
    for (const piece of pieces) {
      if (piece.value === undefined || piece.path === 'searchTitle' || piece.path === 'description') continue;
      const found = at(inLanguage(language, piece.path));
      const value = asValue(fieldOf(piece), piece.value);
      if (piece.only === 'alt') lookAtAlt(String(value), found);
      else if (piece.only === 'label') lookAtLink(String(value), language, found);
      else lookAt(fieldOf(piece), value, language, found);
    }
    // Belgium shows the gaps of the Netherlands. They are in the list already.
    const isFirst = baseOf(config, language) === undefined;
    const missing = pieces.filter(({ state, field }) => state === 'missing' && field?.kind !== 'price').length;
    if (missing > 0 && isFirst) {
      add({ code: 'not-translated', path: inLanguage(language, 'title'), inside: null, words: '', count: missing });
    }
  }
  return [...tips.values()];
}

const nameOf = (language: string) => new Intl.Locale(language).language;

function lookAt(field: Field, value: unknown, language: string, found: Found): void {
  switch (field.kind) {
    case 'text':
      return lookAtWords(String(value), found);
    case 'longText':
      return String(value).split(/\n+/).forEach((paragraph) => lookAtWords(paragraph, found));
    case 'image':
      return lookAtPhoto(value as Image | null, found);
    case 'link':
      return value ? lookAtLink((value as Link).label, language, found) : undefined;
    case 'file':
      return value ? lookAtLink((value as Download).label, language, found) : undefined;
    case 'richText':
      return lookAtBlocks(value as Block[], language, found);
    case 'list':
      return (value as ({ id: string } & Record<string, unknown>)[]).forEach((row, i) => {
        for (const [name, inner] of Object.entries(field.fields)) {
          lookAt(inner, row[name], language, (code, words) => found(code, words, { kind: 'row', id: row.id, place: i + 1 }));
        }
      });
  }
}

// ---------- Photos ----------

function lookAtPhoto(image: Image | null, found: Found): void {
  if (image === null || image.decorative) return;
  if (image.alt.trim() === '') found('no-alt');
  else lookAtAlt(image.alt, found);
}
/** "IMG_2041.jpg", "DSC0012" or only "photo". Many cameras and phones have their own. */
const FILE_NAME = /^(?:\S+\.(?:jpe?g|png|webp|avif|gif|heic|tiff?)|(?:img|dsc[fn]?|dcim|pxl|screenshot|schermafbeelding|photo|picture|image|foto|afbeelding|bild|imagen)[\d\s_.-]*)$/i;
function lookAtAlt(alt: string, found: Found): void {
  if (FILE_NAME.test(alt.trim())) found('alt-is-file-name', alt);
}

// ---------- Texts ----------

const MANY_WORDS = 100;
function lookAtWords(text: string, found: Found): void {
  const letters = text.match(/\p{L}/gu)?.length ?? 0;
  // A short one is often a name or an abbreviation. Many scripts have no capitals at all.
  if (letters >= 10 && text === text.toUpperCase() && text !== text.toLowerCase()) found('capitals', text);
  if (text.trim().split(/\s+/).length > MANY_WORDS) found('long-text', text);
}

const wordsOf = (text: readonly TextPiece[]): string => text.map((piece) => piece.text).join('');

function lookAtBlocks(blocks: readonly Block[], language: string, found: Found): void {
  let hasHeading = false;
  blocks.forEach((block, i) => {
    const here: Found = (code, words) => found(code, words, { kind: 'part', id: block.id, place: i + 1 });
    if (block.type === 'image') lookAtPhoto(block.image, here);
    // An empty button can't be published. That is a mistake and not a tip.
    if (block.type === 'button' && block.label.trim() !== '') lookAtLink(block.label, language, here);
    if (block.type === 'quote') lookAtWords(block.text, here);
    if (block.type !== 'text') return;
    block.parts.forEach((part, n) => {
      const lines = part.type === 'list' ? part.items.map((item) => item.text) : [part.text];
      for (const line of lines) {
        lookAtWords(wordsOf(line), here);
        for (const link of linksIn(line)) lookAtLink(link, language, here);
      }
      if (part.type === 'heading' && wordsOf(part.text).trim() !== '') {
        // The title of the page comes first, then headings, then small headings.
        if (part.level === 3 && !hasHeading) here('starts-with-small-heading', wordsOf(part.text));
        hasHeading = true;
      }
      if (looksLikeHeading(part) && isText(block.parts[n + 1])) here('bold-as-heading', wordsOf(part.text));
    });
  });
}

const isText = (part: TextPart | undefined): boolean =>
  part?.type === 'list' || (part?.type === 'paragraph' && wordsOf(part.text).trim() !== '');
/** A short line in bold, without an end: "Our prices", and not "We are closed today." */
function looksLikeHeading(part: TextPart): part is Extract<TextPart, { type: 'paragraph' }> {
  if (part.type !== 'paragraph') return false;
  const words = wordsOf(part.text).trim();
  return (
    words !== '' &&
    words.length <= 60 &&
    !/[.!?,;…。！？]$/.test(words) &&
    part.text.every(({ text, bold, link }) => text.trim() === '' || (bold === true && link === undefined)) &&
    !part.text.some(({ text }) => text.includes('\n'))
  );
}

// ---------- Links ----------

/** The words of each link. Half of a link can be bold, and then it is stored in two pieces. */
function linksIn(text: readonly TextPiece[]): string[] {
  const links: string[] = [];
  let last: string | undefined;
  for (const piece of text) {
    if (piece.link !== undefined && piece.link === last) links[links.length - 1] += piece.text;
    else if (piece.link !== undefined) links.push(piece.text);
    last = piece.link;
  }
  return links.filter((words) => words.trim() !== '');
}

/** Says nothing when a screen reader lists all links of a page. Only when it is the whole link. */
const VAGUE: Record<string, readonly string[]> = {
  en: ['here', 'click here', 'click', 'this', 'this link', 'link', 'more', 'read more', 'learn more', 'more info', 'more information', 'see more', 'go', 'continue', 'details', 'this page'],
  nl: ['hier', 'klik hier', 'klik', 'deze link', 'link', 'meer', 'lees meer', 'lees verder', 'lees hier meer', 'meer info', 'meer informatie', 'bekijk', 'verder', 'ga verder', 'details', 'deze pagina'],
  de: ['hier', 'hier klicken', 'klicken sie hier', 'klick hier', 'link', 'dieser link', 'mehr', 'mehr lesen', 'weiterlesen', 'mehr erfahren', 'mehr infos', 'mehr informationen', 'weiter', 'details'],
  fr: ['ici', 'cliquez ici', 'cliquer ici', 'lien', 'ce lien', 'plus', 'lire la suite', 'lire plus', 'en savoir plus', 'voir plus', 'plus d’infos', 'suite', 'détails'],
  es: ['aquí', 'haz clic aquí', 'haga clic aquí', 'clic aquí', 'enlace', 'este enlace', 'más', 'leer más', 'ver más', 'saber más', 'más información', 'continuar', 'detalles'],
};
function lookAtLink(words: string, language: string, found: Found): void {
  const plain = words.toLowerCase().replace(/'/g, '’').replace(/[^\p{L}\p{N}’]+/gu, ' ').trim();
  if (plain === '') found('link-without-words');
  else if (VAGUE[nameOf(language)]?.includes(plain)) found('vague-link', words);
  // "example.com" is fine to read out. A long address isn't.
  else if (/^(?:https?:\/\/|www\.)\S+$/i.test(words.trim())) found('address-as-link', words);
  else lookAtWords(words, found);
}
