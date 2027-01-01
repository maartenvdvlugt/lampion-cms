/**
 * Lampion in a Next.js website: pages that are in the HTML, everything search engines need, and
 * new content right after publishing. What isn't special to Next.js is in `packages/website`.
 */
import {
  alternatesOf,
  directionOf,
  formIn,
  formatsOf,
  isObject,
  languageOfPath,
  languagesOf,
  localeOf,
  parseItem,
  structuredData,
  websiteData,
  type Config,
  type ContentTypes,
  type FormInLanguage,
  type Formats,
  type Image,
  type Item,
  type Preview,
} from '@lampion-cms/core';
import { searchText } from '@lampion-cms/search';
import { createWebsite, type MessageTarget, type Website, type WebsiteOptions } from '@lampion-cms/website';
import type { Metadata, MetadataRoute } from 'next';
import { revalidateTag } from 'next/cache';
import { notFound, redirect } from 'next/navigation';
import { cache } from 'react';
import { photoWith, richTextWith, type PhotoProps, type RichTextProps } from './RichText.tsx';
import type { ReactElement, ReactNode } from 'react';

export type { Blocks, PhotoProps, RichTextProps } from './RichText.tsx';

export interface LampionOptions<T extends ContentTypes = ContentTypes> extends Omit<WebsiteOptions, 'request'> {
  /** The address of your admin, such as "https://my-shop.web.app". */
  admin: string;
  /**
   * After how many seconds a page looks for new content by itself. Without it: an hour. The admin
   * tells the website when something is published, so this is only for when that message got lost.
   */
  refreshAfter?: number;
  /**
   * What visitors see as the title, in search results and in the search of the website. Without it,
   * a fixed page has its name in the admin, such as "News page".
   */
  titleOf?: (item: Item<T>) => string | undefined;
}

/** What Next.js gives to a page in the folder `app/[[...path]]`. */
export type Params = Promise<{ path?: string[] }>;

export interface Lampion<T extends ContentTypes> extends Pick<Website<T>, 'one' | 'many' | 'fileAddress'> {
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
  /** The item that an editor is working on. For the function that you give to `<Preview>`. */
  previewOf(given: Preview, path: string): Item<T> | null;
  /** For `<Form>`: `<Form {...lampion.form('contact', item.language)} />`. */
  form(name: string, language?: string): { form: FormInLanguage; target: MessageTarget };
  /** Dates, times and prices, the way people in this language write them. */
  formats(language: string): Formats;
  /** Tells search engines and AI assistants what is on the page. Invisible. */
  StructuredData(props: { item: Item<T> }): ReactElement;
  Photo(props: PhotoProps): ReactNode;
  RichText(props: RichTextProps): ReactNode;
}

/** For going through all types, without knowing which one it is. */
interface Loose {
  one(type: string, language: string): Promise<Item | null>;
  many(type: string, options: { language: string }): Promise<Item[]>;
}
const tagOf = (type: string) => `lampion:${type}`;
/**
 * Next.js also keeps answers from one build to the next, and then a new build can show texts from
 * before the last time someone published. Another header makes it ask again. Firestore ignores it.
 */
const thisBuild = (): Record<string, string> =>
  process.env.NEXT_PHASE === 'phase-production-build' && process.env.LAMPION_BUILD ? { 'X-Lampion-Build': process.env.LAMPION_BUILD } : {};
const pathOf = async (params: Params) => `/${((await params).path ?? []).join('/')}`;

export function createLampion<const T extends ContentTypes>(config: Config<T>, options: LampionOptions<NoInfer<T>>): Lampion<T> {
  const { admin, refreshAfter = 3600, titleOf, ...rest } = options;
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
  const Photo = photoWith(addressOf);

  return {
    one: cache(website.one) as Website<T>['one'],
    many: website.many,
    fileAddress: website.fileAddress,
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
        title: isHome ? site.name : `${title} | ${site.name}`,
        ...(description && { description }),
        alternates: { canonical: url, languages },
        openGraph: {
          type: 'website',
          siteName: site.name,
          title: isHome ? site.name : title,
          ...(description && { description }),
          url,
          locale: localeOf(config, item.language).replace('-', '_'),
          ...(photo && image && { images: [{ url: full(image), alt: photo.decorative ? '' : photo.alt }] }),
        },
        twitter: { card: image ? 'summary_large_image' : 'summary' },
      };
    },

    async staticParams() {
      return (await website.addresses()).map(({ path }) => ({ path: decodeURI(path).split('/').filter(Boolean) }));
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
      const { origin } = new URL(admin);
      if (request.headers.get('origin') !== origin) return new Response(null, { status: 403 });
      const headers = { 'Access-Control-Allow-Origin': origin, Vary: 'Origin' };
      const type = (await request.text()).trim();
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

    previewOf(given, path) {
      // This comes from a browser, so it can be anything. `parseItem` makes it safe to show.
      if (!isObject(given) || typeof given.id !== 'string' || typeof path !== 'string') return null;
      const { item } = parseItem(config, given.id, given.data, languageOfPath(config, path).language);
      return item?.path === path ? item : null;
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

/** The first photo of an item, for social media. */
function photoOf(config: Config, item: { type: string; fields: unknown }): Image | null {
  const fields = item.fields as Record<string, unknown>;
  const names = Object.entries(config.types[item.type]?.fields ?? {}).flatMap(([name, { kind }]) => (kind === 'image' ? [name] : []));
  return names.map((name) => fields[name] as Image | null).find((photo) => photo !== null) ?? null;
}
