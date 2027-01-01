/**
 * An item is one page, post or other piece of content.
 *
 * Every item is stored as the developer's own `fields` inside a small fixed
 * wrapper. The security rules check the wrapper, so its shape is the same on
 * every website. Change it here and in firebase/firestore.rules together.
 */
import { sectionOf, type Config, type ContentType, type ContentTypes } from './config.ts';
import { parseFields, type ValuesOf } from './fields.ts';
import { audienceOfUpload, uploadsIn } from './media.ts';
import { isObject, type Problem } from './problems.ts';

/** The version of the wrapper. Goes up when stored content has to be converted. */
export const SCHEMA = 1;

export const COLLECTIONS = {
  team: 'team',
  invites: 'invites',
  roles: 'roles',
  settings: 'settings',
  visitors: 'visitors',
  drafts: 'drafts',
  published: 'published',
  versions: 'versions',
  orders: 'orders',
} as const;

/** What a draft and its published copy have in common. */
export interface Content {
  schema: typeof SCHEMA;
  type: string;
  section: string;
  audience: string;
  /** The last part of the address, or null when the item has no address of its own. */
  slug: string | null;
  title: string;
  /** One or two sentences for search engines and social media. */
  description: string;
  fields: Record<string, unknown>;
  /**
   * What the website sorts a list by, copied from the field in `order`. Every website can
   * then use the same database index. Null for a fixed page, or a list ordered by hand.
   */
  sort: string | number | null;
  /** The uploaded files it uses, so Media can tell where a file is needed. */
  files: string[];
  /** Goes up by one with every save. Protects against overwriting someone else's work. */
  revision: number;
}

/** Only the team can read this. `Time` is a Firestore timestamp, or its server-time placeholder. */
export interface Draft<Time = unknown> extends Content {
  createdAt: Time;
  createdBy: string;
  updatedAt: Time;
  updatedBy: string;
  /** Set when the item is in the bin. */
  deletedAt: Time | null;
}

/** Visitors can read this, so it says nothing about who wrote it. */
export interface Published<Time = unknown> extends Content {
  /** Old addresses, so that links to them keep working. */
  formerSlugs: string[];
  /** The id of this version in the history. */
  version: string;
  firstPublishedAt: Time;
  publishedAt: Time;
}

/**
 * One version in the history. Every publish adds one, and nobody can change it.
 * Only the team can read this.
 */
export interface Version<Time = unknown> extends Content {
  item: string;
  formerSlugs: string[];
  publishedAt: Time;
  publishedBy: string;
}

const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
export const MAX_SLUG = 100;
export const MAX_FORMER_SLUGS = 50;

export const isSlug = (value: unknown): value is string =>
  typeof value === 'string' && value.length <= MAX_SLUG && SLUG.test(value);

/** "Où est le café?" becomes "ou-est-le-cafe". Empty when no usable letter is left. */
export function slugFrom(title: string): string {
  return title
    .normalize('NFKD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/ß/g, 'ss')
    .replace(/æ/g, 'ae')
    .replace(/œ/g, 'oe')
    .replace(/ø/g, 'o')
    .replace(/ł/g, 'l')
    .replace(/['’]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .slice(0, MAX_SLUG)
    .replace(/^-+|-+$/g, '');
}

/** What an editor can change about an item. */
export type Changes = Partial<
  Pick<Content, 'title' | 'slug' | 'audience' | 'description' | 'fields'>
>;
interface By<Time> {
  uid: string;
  now: Time;
}

function typeOf(config: Config, name: string): ContentType {
  const type = Object.hasOwn(config.types, name) ? config.types[name] : undefined;
  if (type === undefined) throw new Error(`There is no type "${name}" in lampion.config.ts.`);
  return type;
}

/** The parts of the wrapper that follow from the content itself. */
function derived(type: ContentType, title: string, fields: Record<string, unknown>) {
  const order = type.amount === 'one' ? 'by hand' : (type.order ?? 'title');
  const value = order === 'by hand' ? null : order === 'title' ? title : (fields[order.field] ?? '');
  const sort =
    typeof value === 'string' ? value.trim().toLowerCase().slice(0, 200)
    : typeof value === 'number' ? value
    : null;
  return { sort, files: [...new Set(uploadsIn(fields).map((upload) => upload.path))].sort() };
}

/** A new draft, ready to save. A fixed page uses the name of its type as its id. */
export function newDraft<Time>(
  config: Config,
  typeName: string,
  by: By<Time>,
  content: Changes = {},
): Draft<Time> {
  const type = typeOf(config, typeName);
  const title = content.title ?? (type.amount === 'one' ? type.label : '');
  const hasSlug = type.amount === 'many' && type.path !== undefined;
  const fields = content.fields ?? {};
  return {
    schema: SCHEMA,
    type: typeName,
    section: sectionOf(typeName, type),
    audience: content.audience ?? type.audience ?? 'public',
    slug: hasSlug ? (content.slug ?? (slugFrom(title) || null)) : null,
    title,
    description: content.description ?? '',
    fields,
    ...derived(type, title, fields),
    revision: 1,
    createdAt: by.now,
    createdBy: by.uid,
    updatedAt: by.now,
    updatedBy: by.uid,
    deletedAt: null,
  };
}

/** The draft after a change, ready to save. */
export function changedDraft<Time>(
  config: Config,
  draft: Draft<Time>,
  changes: Changes,
  by: By<Time>,
): Draft<Time> {
  const next = { ...draft, ...changes };
  return {
    ...next,
    ...derived(typeOf(config, draft.type), next.title, next.fields),
    revision: draft.revision + 1,
    updatedAt: by.now,
    updatedBy: by.uid,
  };
}

/** "Put an old version back": its content becomes the draft, which can then be published. */
export const restoredDraft = <Time>(
  config: Config,
  draft: Draft<Time>,
  { title, slug, audience, description, fields }: Version<Time>,
  by: By<Time>,
): Draft<Time> =>
  changedDraft(config, draft, { title, slug, audience, description, fields }, by);

/**
 * What to write when a draft is published, all in one step: the copy for the
 * website and the new version in the history.
 *
 * `last` is the copy that is on the website now, or else the newest version in
 * the history. It keeps old addresses working.
 */
export function publication<Time>(
  draft: Draft<Time>,
  last: Published<Time> | Version<Time> | null,
  ids: { item: string; version: string },
  by: By<Time>,
): { published: Published<Time>; version: Version<Time> } {
  const { createdAt: _1, createdBy: _2, updatedAt: _3, updatedBy: _4, deletedAt: _5, ...content } = draft;
  const former = [...new Set([...(last?.formerSlugs ?? []), last?.slug ?? ''])]
    .filter((slug) => slug !== '' && slug !== draft.slug)
    .slice(-MAX_FORMER_SLUGS);
  const shared = { ...content, formerSlugs: former, publishedAt: by.now };
  return {
    published: {
      ...shared,
      version: ids.version,
      firstPublishedAt: last !== null && 'firstPublishedAt' in last ? last.firstPublishedAt : by.now,
    },
    version: { ...shared, item: ids.item, publishedBy: by.uid },
  };
}

/** True when visitors see exactly what is in the draft: the lantern is lit. */
export const isUpToDate = (draft: Draft, published: Published | null): boolean =>
  published !== null && published.revision === draft.revision;

/** An item that is safe to show. `type` tells you which fields it has. */
export type Item<T extends ContentTypes = ContentTypes> = {
  [Name in keyof T & string]: {
    id: string;
    type: Name;
    section: string;
    audience: string;
    /** The address on the website, or null when the item has no page of its own. */
    path: string | null;
    title: string;
    description: string;
    fields: ValuesOf<T[Name]['fields']>;
  };
}[keyof T & string];

/**
 * Reads a draft or a published copy.
 *
 * - On the website: show `item`, and skip it when it is null.
 * - In the admin: don't publish while there are `problems`.
 */
export function parseItem<const T extends ContentTypes>(
  config: Config<T>,
  id: string,
  raw: unknown,
): { item: Item<T> | null; problems: Problem[] } {
  const refuse = (path: string, code: Problem['code']) => ({ item: null, problems: [{ path, code }] });

  if (!isObject(raw)) return refuse('', 'wrong-kind');
  const name = raw.type;
  const type =
    typeof name === 'string' && Object.hasOwn(config.types, name) ? config.types[name] : undefined;
  if (typeof name !== 'string' || type === undefined) return refuse('type', 'unknown-type');
  // Without these two checks, someone who may only edit news could take over another page.
  if (raw.section !== sectionOf(name, type)) return refuse('section', 'wrong-section');
  if (type.amount === 'one' && id !== name) return refuse('id', 'wrong-id');
  if (typeof raw.audience !== 'string') return refuse('audience', 'wrong-kind');

  let path = type.path ?? null;
  if (path !== null && type.amount === 'many') {
    if (!isSlug(raw.slug)) return refuse('slug', 'bad-slug');
    path = path.replace(':slug', raw.slug);
  }

  const problems: Problem[] = [];
  const title = typeof raw.title === 'string' ? raw.title : '';
  if (title.trim() === '') problems.push({ path: 'title', code: 'required' });
  const { value: fields, problems: inFields } = parseFields(type.fields, raw.fields);
  problems.push(...inFields, ...hiddenFiles(fields, raw.audience));

  const item = {
    id,
    type: name,
    section: raw.section,
    audience: raw.audience,
    path,
    title,
    description: typeof raw.description === 'string' ? raw.description : '',
    fields,
  };
  return { item: item as unknown as Item<T>, problems };
}

/** Finds files that the readers of this item aren't allowed to see. */
const hiddenFiles = (fields: unknown, audience: string): Problem[] =>
  uploadsIn(fields)
    .filter(({ path }) => !['public', audience].includes(audienceOfUpload(path) ?? ''))
    .map(({ at }) => ({ path: at, code: 'file-not-visible' }));

/**
 * Puts a list in the order that the editor made by hand. `stored` is the document
 * in `orders` with the name of the type. Items it doesn't mention come last.
 */
export function inOrder<T extends { id: string }>(
  config: Config,
  typeName: string,
  items: readonly T[],
  stored: unknown,
): T[] {
  const known =
    isObject(stored) &&
    Array.isArray(stored.ids) &&
    stored.section === sectionOf(typeName, typeOf(config, typeName));
  const place = new Map((known ? (stored.ids as unknown[]) : []).map((id, i) => [id, i]));
  const placeOf = (item: T) => place.get(item.id) ?? Infinity;
  return items.toSorted((a, b) => (placeOf(a) === placeOf(b) ? 0 : placeOf(a) - placeOf(b)));
}
