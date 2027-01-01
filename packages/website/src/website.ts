/**
 * What a website needs from Lampion: a page, a list, the item at an address, and every address.
 *
 * It works in any website that can fetch on a server or while it is built, so that the text is in
 * the HTML for search engines and AI assistants. `packages/next` adds what is special to Next.js.
 */
import {
  inOrder,
  inTitleOrder,
  isSlug,
  languageOfPath,
  languagesOf,
  parseItem,
  pathIn,
  slugKeys,
  uploadAddress,
  type Config,
  type ContentTypes,
  type Image,
  type Download,
  type Item,
} from '@lampion-cms/core';
import { findOrder, findPublished, type Database, type RequestOptions, type Stored } from './firestore.ts';

/** From the Firebase console: Project settings, Your apps. None of this is secret. */
export interface FirebaseProject {
  projectId: string;
  /** Only needed when photos can be uploaded. */
  storageBucket?: string;
}

export interface WebsiteOptions {
  firebase: FirebaseProject;
  /** More options for each `fetch`, such as how long your framework may keep the answer. */
  request?: RequestOptions;
  /** Only for trying Lampion on your own computer, with Firebase's test version. */
  local?: { host: string; firestorePort: number; storagePort?: number } | undefined;
}

export interface ManyOptions {
  language?: string;
  /** Such as 3, for the newest three. Without it you get all of them. */
  limit?: number;
}

export interface WebsiteAddress {
  type: string;
  language: string;
  /** Such as "/de/kontakt". */
  path: string;
  /** Every language it is in. For `alternatesOf`. */
  languages: Item['languages'];
  publishedAt: Date;
}

type NameWith<T extends ContentTypes, Amount> = {
  [Name in keyof T & string]: T[Name]['amount'] extends Amount ? Name : never;
}[keyof T & string];
type ItemOf<T extends ContentTypes, Name> = Extract<Item<T>, { type: Name }>;

export interface Website<T extends ContentTypes> {
  /** A fixed page, such as Contact. Null when it isn't on the website, or not in this language. */
  one<Name extends NameWith<T, 'one'>>(type: Name, language?: string): Promise<ItemOf<T, Name> | null>;
  /** The items of a list, in the order of the config. */
  many<Name extends NameWith<T, 'many'>>(type: Name, options?: ManyOptions): Promise<ItemOf<T, Name>[]>;
  /**
   * What is at an address such as "/de/news/neuer-laden". For an old address, `movedTo` is the
   * new one. Null when there is nothing: show "not found".
   */
  at(path: string): Promise<{ item: Item<T>; movedTo: null } | { item: null; movedTo: string } | null>;
  /** Every address of the website, for a sitemap. Pages for members aren't in it. */
  addresses(): Promise<WebsiteAddress[]>;
  /** The address of a photo or file, for `src` or `href`. Null when it is uploaded and there is no `storageBucket`. */
  fileAddress(file: Image | Download): string | null;
}

/** Firestore answers go up to this many at once. Next.js doesn't remember an answer over 2 MB. */
const AT_ONCE = 50;

export function createWebsite<const T extends ContentTypes>(config: Config<T>, options: WebsiteOptions): Website<T> {
  const { local, firebase } = options;
  const database: Database = {
    projectId: firebase.projectId,
    server: local && `http://${local.host}:${local.firestorePort}`,
    request: options.request ?? (() => ({})),
  };
  const main = config.site.language;
  const types = Object.entries(config.types).sort(([, a], [, b]) => a.amount === b.amount ? 0 : a.amount === 'one' ? -1 : 1);
  const read = ({ id, data }: Stored, language: string): Item<T>[] => {
    const { item } = parseItem(config, id, data, language);
    return item === null ? [] : [item];
  };

  /**
   * A fixed page has the name of its type as id. Asking for that id gives "refused" when the page
   * isn't published yet, because the rules can't see whether it is public. Asking for the type doesn't.
   */
  const fixed = async (type: string, only?: readonly string[]) =>
    (await findPublished(database, { type, ...(only && { only }) })).filter(({ id }) => id === type);

  async function one(type: string, language = main): Promise<Item<T> | null> {
    return (await fixed(type)).flatMap((stored) => read(stored, language))[0] ?? null;
  }

  async function many(type: string, { language = main, limit = Infinity }: ManyOptions = {}): Promise<Item<T>[]> {
    const order = config.types[type]?.order ?? 'title';
    const byField = typeof order === 'object';
    // Only the database knows which items come first when a list is sorted by a field.
    const wanted = byField ? limit : Infinity;
    const items: Item<T>[] = [];
    let after: Stored | undefined;
    do {
      const size = Math.min(wanted - items.length, AT_ONCE);
      const found = await findPublished(database, {
        type,
        sort: byField && order.first === 'highest' ? 'DESCENDING' : 'ASCENDING',
        limit: size,
        ...(after && { after }),
      });
      // Some may not be in this language. Then the next ones are needed too.
      for (const stored of found) items.push(...read(stored, language));
      after = found.length < size ? undefined : found.at(-1);
    } while (after && items.length < wanted);
    const sorted =
      order === 'title' ? inTitleOrder(items, language)
      : order === 'by hand' ? inOrder(config, type, items, await findOrder(database, type))
      : items;
    return sorted.slice(0, limit);
  }

  return {
    one: one as unknown as Website<T>['one'],
    many: many as unknown as Website<T>['many'],

    async at(address) {
      const path = plain(address);
      if (path === null) return null;
      const { language } = languageOfPath(config, path);
      for (const [name, type] of types) {
        if (type.amount === 'one') {
          if (pathIn(config, type, language, null) !== encodeURI(path)) continue;
          const item = await one(name, language);
          return item && { item, movedTo: null };
        }
        // Everything before the slug, such as "/de/news/".
        const before = decodeURI(pathIn(config, type, language, 'x') ?? 'x').slice(0, -1);
        const slug = path.slice(before.length);
        if (before === '' || !path.startsWith(before) || !isSlug(slug)) continue;
        const found = await findPublished(database, { type: name, slugs: slugKeys(config, language, slug), limit: 5 });
        const items = found.flatMap((stored) => read(stored, language));
        const exact = items.find((item) => item.path === encodeURI(path));
        if (exact) return { item: exact, movedTo: null };
        const movedTo = items[0]?.path;
        if (movedTo) return { item: null, movedTo };
      }
      return null;
    },

    async addresses() {
      // Without the texts themselves, because a whole website can be a lot.
      const only = ['type', 'section', 'audience', 'slug', 'title', 'translations', 'publishedAt'];
      const all = await Promise.all(
        types.filter(([, { path }]) => path !== undefined).map(async ([type, { amount }]) => {
          const found = await (amount === 'one' ? fixed(type, only) : findPublished(database, { type, only }));
          return found.flatMap((stored) =>
            languagesOf(config).flatMap((language) =>
              read(stored, language).flatMap(({ path, languages }) =>
                path === null ? [] : [{ type, language, path, languages, publishedAt: new Date(String(stored.data.publishedAt)) }],
              ),
            ),
          );
        }),
      );
      return all.flat();
    },

    fileAddress(file) {
      if (file.source === 'address') return file.address;
      const { storageBucket } = firebase;
      if (storageBucket === undefined) return null;
      return local?.storagePort === undefined
        ? uploadAddress(storageBucket, file.path)
        : uploadAddress(storageBucket, file.path, `http://${local.host}:${local.storagePort}`);
    },
  };
}

/** An address without %-codes and without a slash at the end. Null when it can't be read. */
function plain(address: string): string | null {
  try {
    const path = decodeURI(address).normalize('NFC');
    // Not with a regular expression: those are slow on an address with a great many slashes.
    let end = path.length;
    while (end > 1 && path[end - 1] === '/') end--;
    return path.slice(0, end);
  } catch {
    return null;
  }
}
