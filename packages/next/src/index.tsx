/**
 * Lampion in a Next.js website: pages that are in the HTML, everything search engines need, and
 * new content right after publishing. What isn't special to Next.js is in `packages/website`.
 */
import {
  accountPath,
  alternatesOf,
  audienceOfUpload,
  directionOf,
  formIn,
  formatsOf,
  isObject,
  languageOfPath,
  languagesOf,
  localeOf,
  parseItem,
  pathIn,
  safeOrigin,
  structuredData,
  togetherIn,
  websiteData,
  withDrafts,
  type Config,
  type ContentTypes,
  type Copy,
  type Download,
  type FormInLanguage,
  type Formats,
  type Image,
  type Item,
  type Preview,
  type Related,
} from '@lampion-cms/core';
import { searchText } from '@lampion-cms/search';
import type { Connection } from '@lampion-cms/visitors';
import { accountTexts, type AccountTexts } from '@lampion-cms/visitors/texts';
import { createWebsite, type FirebaseProject, type ManyOptions, type MessageTarget, type Website, type WebsiteOptions } from '@lampion-cms/website';
import type { Metadata, MetadataRoute } from 'next';
import { revalidateTag } from 'next/cache';
import { notFound, redirect } from 'next/navigation';
import { cache } from 'react';
import { AccountForm } from './Account.tsx';
import { MembersOnly, type ShowForMember } from './Members.tsx';
import { ProtectedLink, ProtectedPhoto } from './ProtectedFile.tsx';
import { photoWith, richTextWith, type PhotoProps, type RichTextProps } from './RichText.tsx';
import type { ReactElement, ReactNode } from 'react';

export type { Blocks, PhotoProps, RichTextProps } from './RichText.tsx';

export type { ShowForMember } from './Members.tsx';
export type { ForMember } from '@lampion-cms/website';

export interface LampionOptions<T extends ContentTypes = ContentTypes> extends Omit<WebsiteOptions, 'request' | 'firebase' | 'local'> {
  /** `apiKey` is only needed when visitors can log in. It isn't secret. */
  firebase: FirebaseProject & { apiKey?: string };
  /** Only for trying Lampion on your own computer, with Firebase's test version. */
  local?: (NonNullable<WebsiteOptions['local']> & { authPort: number }) | undefined;
  /** Your own words on the account page, by language: `{ en: { logIn: 'Sign in' } }`. */
  accountTexts?: Readonly<Record<string, Partial<AccountTexts>>>;
  /** The address of your admin, such as "https://my-shop.web.app". */
  admin: string;
  /**
   * After how many seconds a page looks for new content by itself. Without it: an hour. The admin
   * tells the website when something is published, so this is only for when that message got lost.
   */
  refreshAfter?: number;
  /**
   * What visitors see as the title, in search results and in the search of the website. Without it,
   * a fixed page has its name in the admin, such as "News page". The home page has the name of the
   * website in search results. What someone fills in as "Title in Google" comes first.
   */
  titleOf?: (item: Item<T>) => string | undefined;
}

/** What Next.js gives to a page in the folder `app/[[...path]]`. */
export type Params = Promise<{ path?: string[] }>;

/** Gives other content: `lampion` for visitors, or what `lampion.preview` gives in a preview. */
export type Reader<T extends ContentTypes> = Pick<Website<T>, 'one' | 'many' | 'related'>;

export interface Lampion<T extends ContentTypes> extends Pick<Website<T>, 'one' | 'many' | 'related' | 'fileAddress' | 'forMember'> {
  /** The item at this address. Shows "not found" when there is none, and sends old addresses on. */
  find(params: Params): Promise<Item<T>>;
  /** The language of this address, for `<html lang dir>`. */
  language(params: Params): Promise<{ lang: string; dir: 'ltr' | 'rtl' }>;
  /** Title, description, languages and what social media show. */
  metadata(item: Item<T>): Metadata;
  /** For `generateStaticParams`, so every page is ready before the first visitor comes. */
  staticParams(): Promise<{ path: string[] }[]>;
  /** For app/sitemap.ts. */
  sitemap(): Promise<MetadataRoute.Sitemap>;
  /** For app/robots.ts. */
  robots(): MetadataRoute.Robots;
  /** For app/lampion/refresh/route.ts. The admin calls it after publishing. */
  refresh(request: Request): Promise<Response>;
  /**
   * For app/lampion/search/[language]/route.ts: the text of every page in one language. The browser
   * loads it when a visitor starts to search. See `useSearch`.
   */
  searchFile(request: Request, context: { params: Promise<{ language: string }> }): Promise<Response>;
  /** For `generateStaticParams` in the same file. */
  searchLanguages(): { language: string }[];
  /**
   * The page that an editor is working on. For the function that you give to `<Preview>`. Inside `show`,
   * use `from` for other content. It also has the drafts without a page of their own, such as reviews.
   * `lampion` itself never has drafts.
   */
  preview(given: Preview, path: string, show: (item: Item<T>, from: Reader<T>) => ReactNode): ReactNode;
  /** Only the item, without the drafts of other content. */
  previewOf(given: Preview, path: string): Item<T> | null;
  /** For `<Form>`: `<Form {...lampion.form('contact', item.language)} />`. */
  form(name: string, language?: string): { form: FormInLanguage; target: MessageTarget };
  /** Dates, times and prices, the way people in this language write them. */
  formats(language: string): Formats;
  /** Tells search engines and AI assistants what is on the page. Invisible. */
  StructuredData(props: { item: Item<T> }): ReactElement;
  Photo(props: PhotoProps): ReactNode;
  RichText(props: RichTextProps): ReactNode;
  /** A link to download a file. Also works for a file that only members may see. */
  FileLink(props: { file: Download | null; language?: string }): ReactNode;

  // ---------- Only when visitors can log in: `visitors` in lampion.config.ts ----------

  /** Whether this is the address where visitors log in. */
  isAccount(params: Params): Promise<boolean>;
  /** The title of that page. It stays out of search engines. */
  accountMetadata(params: Params): Promise<Metadata>;
  /** Signing up, logging in, a forgotten password and deleting an account. */
  Account(props: { params: Params }): Promise<ReactElement>;
  /** Around your "not found" page. Shows what is at an address for members, after they log in. */
  MembersOnly(props: { show: ShowForMember; children: ReactNode }): ReactNode;
  /** For app/lampion/file/route.ts: photos and files that only members may see. */
  file(request: Request): Promise<Response>;
}

/** For going through all types, without knowing which one it is. */
interface Loose {
  one(type: string, language?: string): Promise<Item | null>;
  many(type: string, options?: ManyOptions): Promise<Item[]>;
  related(field: readonly Related[], language?: string): Promise<Item[]>;
}
const tagOf = (type: string) => `lampion:${type}`;
/**
 * Next.js also keeps answers from one build to the next, also those from while the website ran. Then a
 * new build can show texts from before the last time someone published. Another header makes it ask
 * again. Firestore ignores it.
 */
const thisBuild = (): Record<string, string> => (process.env.LAMPION_BUILD ? { 'X-Lampion-Build': process.env.LAMPION_BUILD } : {});
const pathOf = async (params: Params) => `/${((await params).path ?? []).join('/')}`;

export function createLampion<const T extends ContentTypes>(config: Config<T>, options: LampionOptions<NoInfer<T>>): Lampion<T> {
  const { admin, refreshAfter = 3600, titleOf, accountTexts: ownTexts = {}, ...rest } = options;
  const { firebase, local } = options;
  const adminOrigin = safeOrigin(admin);
  if (config.visitors !== undefined && firebase.apiKey === undefined) {
    throw new Error('Visitors can log in on this website, so createLampion needs firebase.apiKey. Find it in the Firebase console: Project settings, Your apps.');
  }
  // All of this goes to the browser.
  const connection: Connection = {
    ownEmails: config.plugins?.email !== undefined,
    firebase: { projectId: firebase.projectId, apiKey: firebase.apiKey ?? '' },
    ...(local && { local: { host: local.host, authPort: local.authPort, firestorePort: local.firestorePort } }),
  };
  const textsIn = (language: string) => accountTexts(language, ownTexts[language]);
  const website = createWebsite(config, {
    ...rest,
    // Next.js keeps each answer, until something of this type is published.
    request: (type, headers) => ({
      cache: 'force-cache',
      next: { tags: [tagOf(type)], revalidate: refreshAfter },
      headers: { ...headers, ...thisBuild() },
    }),
  });
  // `generateMetadata` and the page ask for the same.
  const at = cache(website.at);
  const addressOf = (image: Image) => website.fileAddress(image);
  const full = (address: string) => new URL(address, config.site.url).href;
  const titleFor = (item: Item<T>) => titleOf?.(item) ?? item.title;
  const Photo = photoWith(addressOf, (path, more) => <ProtectedPhoto connection={connection} path={path} {...more} />);
  const { many: readMany, related: readRelated } = website as unknown as Loose;
  const published = cache(website.one) as Loose['one'];
  /**
   * For one preview: the same as for visitors, with these drafts in it. They are handed on by hand, and
   * never kept somewhere for a while. Next.js can make a page for visitors in the same moment.
   */
  const withThese = (drafts: readonly Copy[]): Pick<Loose, 'one' | 'many' | 'related'> => ({
    async one(type, language = config.site.language) {
      const item = await published(type, language);
      return withDrafts(config, type, item === null ? [] : [item], drafts, language)[0] ?? null;
    },
    async many(type, { language = config.site.language, limit } = {}) {
      // All of them, because a draft can change which ones come first.
      return withDrafts(config, type, await readMany(type, { language }), drafts, language).slice(0, limit);
    },
    async related(field, language = config.site.language) {
      const items = await Promise.all(field.map((one) => {
        const draft = drafts.filter(({ id, data }) => id === one.id && data.type === one.type);
        return draft.length > 0 ? withDrafts(config, one.type, [], draft, language) : readRelated([one], language);
      }));
      return items.flat();
    },
  });
  function previewOf(given: Preview, path: string): Item<T> | null {
    // This comes from a browser, so it can be anything. `parseItem` makes it safe to show.
    if (!isObject(given) || typeof given.id !== 'string' || typeof path !== 'string') return null;
    const { item } = parseItem(config, given.id, given.data, languageOfPath(config, path).language);
    return item?.path === path ? item : null;
  }
  const isAccount = async (params: Params) =>
    config.visitors !== undefined && languageOfPath(config, await pathOf(params)).path === encodeURI(config.visitors.account);

  return {
    one: published as unknown as Website<T>['one'],
    many: website.many,
    related: website.related,
    fileAddress: website.fileAddress,
    forMember: website.forMember,
    Photo,
    RichText: richTextWith(Photo),
    formats: (language) => formatsOf(config, language),
    form: (name, language) => ({
      form: formIn(config, name, language),
      target: {
        projectId: rest.firebase.projectId,
        ...(rest.local && { server: `http://${rest.local.host}:${rest.local.firestorePort}` }),
      },
    }),

    async find(params) {
      const found = await at(await pathOf(params));
      // Both of these stop here, by throwing something that Next.js understands.
      if (found === null) return notFound();
      // Not a permanent one: browsers remember that forever. Then an item that gets its old address
      // back can't be opened anymore. Search engines find the right address in `canonical`.
      return found.movedTo === null ? found.item : redirect(found.movedTo);
    },

    async language(params) {
      const { language } = languageOfPath(config, await pathOf(params));
      return { lang: language, dir: directionOf(language) };
    },

    metadata(item) {
      const title = titleFor(item);
      const { site } = config;
      const url = full(item.path ?? '/');
      const photo = photoOf(config, item);
      const image = photo && addressOf(photo);
      const languages = Object.fromEntries(alternatesOf(config, item).map(({ hreflang, href }) => [hreflang, href]));
      const description = item.description || undefined;
      const isHome = languageOfPath(config, item.path ?? '').path === '/';
      return {
        title: item.searchTitle || (isHome ? site.name : `${title} | ${site.name}`),
        ...(description && { description }),
        alternates: { canonical: url, languages },
        openGraph: {
          type: 'website',
          siteName: site.name,
          title: item.searchTitle || (isHome ? site.name : title),
          ...(description && { description }),
          url,
          locale: localeOf(config, item.language).replace('-', '_'),
          ...(photo && image && { images: [{ url: full(image), alt: photo.decorative ? '' : photo.alt }] }),
        },
        twitter: { card: image ? 'summary_large_image' : 'summary' },
      };
    },

    async staticParams() {
      const accounts = languagesOf(config).flatMap((language) => accountPath(config, language) ?? []);
      const paths = [...(await website.addresses()).map(({ path }) => path), ...accounts];
      return paths.map((path) => ({ path: decodeURI(path).split('/').filter(Boolean) }));
    },

    async sitemap() {
      return (await website.addresses()).map(({ path, languages, publishedAt }) => ({
        url: full(path),
        lastModified: publishedAt,
        alternates: {
          languages: Object.fromEntries(alternatesOf(config, { languages }).map(({ hreflang, href }) => [hreflang, href])),
        },
      }));
    },

    robots: () => ({ rules: { userAgent: '*', allow: '/' }, sitemap: full('/sitemap.xml') }),

    /**
     * Without a login or a secret, on purpose: a secret in the admin would be readable by anyone.
     * All that a stranger can reach with it is that the website reads its public content again.
     */
    async refresh(request) {
      if (request.headers.get('origin') !== adminOrigin) return new Response(null, { status: 403 });
      const headers = { 'Access-Control-Allow-Origin': adminOrigin, Vary: 'Origin' };
      const type = (await shortText(request))?.trim();
      if (type === undefined) return new Response(null, { status: 413, headers });
      if (!Object.hasOwn(config.types, type)) return new Response(null, { status: 400, headers });
      // Only marks what Next.js remembers as old. It stays until there is a new answer, so the website
      // stays online when Firestore doesn't answer. With `expire: 0` every page would fail then.
      revalidateTag(tagOf(type), 'max');
      return new Response(null, { status: 204, headers });
    },

    async searchFile(_request, { params }) {
      const { language } = await params;
      if (!languagesOf(config).includes(language)) return new Response(null, { status: 404 });
      // `one` and `many` give public content only, so nothing else can end up in this file.
      const { one, many } = website as unknown as Loose;
      const items = await Promise.all(
        Object.entries(config.types).map(async ([type, { amount, path }]) => {
          if (path === undefined) return [];
          return amount === 'one' ? [await one(type, language)] : many(type, { language });
        }),
      );
      return Response.json(items.flat().flatMap((item) => (item && searchText(config, { ...item, title: titleFor(item as Item<T>) })) ?? []));
    },
    searchLanguages: () => languagesOf(config).map((language) => ({ language })),

    preview(given, path, show) {
      const item = previewOf(given, path);
      return item && show(item, withThese(togetherIn(config, given)) as unknown as Reader<T>);
    },
    previewOf,

    FileLink({ file, language = config.site.language }) {
      if (file === null) return null;
      const t = textsIn(language);
      const words = file.label || t.file;
      if (file.source === 'upload' && audienceOfUpload(file.path) !== 'public') {
        const name = `${words.replace(/[\\/:*?"<>|]/g, ' ').trim()}.${file.path.split('.').at(-1)}`;
        return <ProtectedLink connection={connection} path={file.path} name={name} failed={t.other}>{words}</ProtectedLink>;
      }
      const address = website.fileAddress(file);
      return address && <a href={address}>{words}</a>;
    },

    isAccount,

    async accountMetadata(params) {
      const { language } = languageOfPath(config, await pathOf(params));
      return { title: `${textsIn(language).logIn} | ${config.site.name}`, robots: { index: false } };
    },

    async Account({ params }) {
      const { language } = languageOfPath(config, await pathOf(params));
      return <AccountForm connection={connection} language={language} texts={textsIn(language)} />;
    },

    MembersOnly({ show, children }) {
      if (config.visitors === undefined) return children;
      const languages = languagesOf(config);
      const places = Object.values(config.types)
        .filter(({ audience }) => audience === 'members')
        .flatMap((type) => languages.flatMap((language) => pathIn(config, type, language, 'x') ?? []).map((path) => (type.amount === 'one' ? path : path.slice(0, -1))));
      return (
        <MembersOnly
          connection={connection}
          // Only what the browser needs.
          config={{ site: config.site, visitors: config.visitors, types: {} }}
          places={places}
          texts={Object.fromEntries(languages.map((language) => [language, textsIn(language)]))}
          show={show}
        >
          {children}
        </MembersOnly>
      );
    },

    /**
     * Firebase decides whether this visitor may have the file, with the same rules as everywhere.
     * The answer is for them only, so nothing on the way may keep it.
     */
    async file(request) {
      const headers = { 'Cache-Control': 'private, no-store', Vary: 'Authorization' };
      const token = /^Bearer (\S+)$/.exec(request.headers.get('authorization') ?? '')?.[1];
      if (token === undefined) return new Response(null, { status: 401, headers });
      const path = new URL(request.url).searchParams.get('path') ?? '';
      const found = await website.forMember(token).protectedFile(path);
      if (found === null) return new Response(null, { status: 404, headers });
      const type = found.headers.get('content-type') ?? 'application/octet-stream';
      return new Response(found.body, { headers: { ...headers, 'Content-Type': type, 'X-Content-Type-Options': 'nosniff', 'Content-Disposition': 'attachment' } });
    },

    StructuredData({ item }) {
      const isHome = languageOfPath(config, item.path ?? '').path === '/';
      const about = structuredData(config, item as Item, { addressOfUpload: (path) => website.fileAddress({ source: 'upload', path, label: '' }) ?? '' });
      return (
        <>
          {/* These two functions make text that can't close the script, whatever an editor typed. */}
          {isHome && <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: websiteData(config) }} />}
          {about && <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: about }} />}
        </>
      );
    },
  };
}

/** The name of a type has at most 40 letters. Anyone can send more, so this stops reading in time. */
async function shortText(request: Request, max = 100): Promise<string | undefined> {
  const reader = request.body?.getReader();
  let bytes = new Uint8Array();
  for (;;) {
    const { done, value } = (await reader?.read()) ?? { done: true, value: undefined };
    if (done) return new TextDecoder().decode(bytes);
    if (bytes.length + value!.length > max) {
      void reader!.cancel().catch(() => {});
      return undefined;
    }
    bytes = new Uint8Array([...bytes, ...value!]);
  }
}

/** The first photo of an item, for social media. */
function photoOf(config: Config, item: { type: string; fields: unknown }): Image | null {
  const fields = item.fields as Record<string, unknown>;
  const names = Object.entries(config.types[item.type]?.fields ?? {}).flatMap(([name, { kind }]) => (kind === 'image' ? [name] : []));
  return names.map((name) => fields[name] as Image | null).find((photo) => photo !== null) ?? null;
}
