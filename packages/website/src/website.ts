/**
 * What a website needs from Lampion: a page, a list, the item at an address, and every address.
 *
 * It works in any website that can fetch on a server or while it is built, so that the text is in
 * the HTML for search engines and AI assistants. `packages/next` adds what is special to Next.js.
 */
import {
  audienceOfUpload,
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
  type KnownAudience,
  type Related,
} from '@lampion-cms/core';
import { findOne, findOrder, findPublished, NotForYou, type Database, type RequestOptions, type Stored } from './firestore.ts';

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
   * The items that a `related` field points to, in the order of the editor. What isn't on the website,
   * not in this language or only for members isn't in it. So this can be empty.
   */
  related<Name extends keyof T & string>(field: readonly Related<Name>[], language?: string): Promise<ItemOf<T, Name>[]>;
  /**
   * What is at an address such as "/de/news/neuer-laden". For an old address, `movedTo` is the
   * new one. Null when there is nothing: show "not found".
   */
  at(path: string): Promise<{ item: Item<T>; movedTo: null } | { item: null; movedTo: string } | null>;
  /** Every address of the website, for a sitemap. Pages for members aren't in it. */
  addresses(): Promise<WebsiteAddress[]>;
  /**
   * The address of a photo or file, for `src` or `href`. Null when it is uploaded and there is no
   * `storageBucket`, and for a file that only members may see. Use `protectedFile` for those.
   */
  fileAddress(file: Image | Download): string | null;
  /**
   * Reads what only members may see, as one visitor. `token` comes from their login, and Firebase
   * checks it. Show the answer only to them: never in a page that is kept or shared.
   */
  forMember(token: string): ForMember<T>;
}

/** Only what is for members. What everyone may see isn't in it, except in `related`. */
export interface ForMember<T extends ContentTypes> extends Pick<Website<T>, 'one' | 'many' | 'related'> {
  /** What is at an address, also an old one. Null when there is nothing for this visitor. */
  at(path: string): Promise<Item<T> | null>;
  /** An uploaded photo or file. Null when it doesn't exist, or isn't for this visitor. */
  protectedFile(path: string): Promise<Response | null>;
}

/** Firestore answers go up to this many at once. Next.js doesn't remember an answer over 2 MB. */
const AT_ONCE = 50;

export function createWebsite<const T extends ContentTypes>(config: Config<T>, options: WebsiteOptions): Website<T> {
  const { local, firebase } = options;
  const connect = (audience: KnownAudience, token?: string): Database => ({
    projectId: firebase.projectId,
    server: local && `http://${local.host}:${local.firestorePort}`,
    request: options.request ?? (() => ({})),
    audience,
    token,
  });
  const addressOfUpload = (path: string): string | null => {
    const { storageBucket } = firebase;
    if (storageBucket === undefined) return null;
    return local?.storagePort === undefined
      ? uploadAddress(storageBucket, path)
      : uploadAddress(storageBucket, path, `http://${local.host}:${local.storagePort}`);
  };
  return { ...reader(config, connect('public')), fileAddress, forMember };

  function fileAddress(file: Image | Download): string | null {
    if (file.source === 'address') return file.address;
    return audienceOfUpload(file.path) === 'public' ? addressOfUpload(file.path) : null;
  }

  function forMember(token: string): ForMember<T> {
    // It goes into a header, so it can only be what Firebase makes: three parts with dots in between.
    const isToken = typeof token === 'string' && /^[\w-]+\.[\w-]+\.[\w-]*$/.test(token);
    const { one, many, related, at } = reader(config, connect('members', isToken ? token : 'none'));
    const orElse = <A extends unknown[], R>(ask: (...a: A) => Promise<R>, nothing: R) => async (...a: A): Promise<R> => {
      if (!isToken) return nothing;
      try {
        return await ask(...a);
      } catch (error) {
        if (error instanceof NotForYou) return nothing;
        throw error;
      }
    };
    return {
      one: orElse(one as never, null) as Website<T>['one'],
      many: orElse(many as never, [] as never) as Website<T>['many'],
      related: orElse(related as never, [] as never) as Website<T>['related'],
      at: orElse(async (path: string) => {
        const found = await at(path);
        // No redirect here: this runs after the page is open already.
        return found?.movedTo ? ((await at(found.movedTo))?.item ?? null) : (found?.item ?? null);
      }, null),
      async protectedFile(path) {
        const address = isToken && typeof path === 'string' && audienceOfUpload(path) !== null ? addressOfUpload(path) : null;
        if (address === null) return null;
        const answer = await fetch(address, { headers: { Authorization: `Firebase ${token}` }, cache: 'no-store' });
        return answer.ok ? answer : null;
      },
    };
  }
}

function reader<const T extends ContentTypes>(config: Config<T>, database: Database): Pick<Website<T>, 'one' | 'many' | 'related' | 'at' | 'addresses'> {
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
      : order === 'by hand' ? inOrder(config, type, inTitleOrder(items, language), await findOrder(database, type))
      : items;
    return sorted.slice(0, limit);
  }

  async function related(field: readonly Related[], language = main): Promise<Item<T>[]> {
    const found = await Promise.all(field.map(async ({ type, id }) => ({ type, stored: await findOne(database, type, id) })));
    return found.flatMap(({ type, stored }) => (stored === null ? [] : read(stored, language).filter((item) => item.type === type)));
  }

  return {
    one: one as unknown as Website<T>['one'],
    many: many as unknown as Website<T>['many'],
    related: related as unknown as Website<T>['related'],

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
