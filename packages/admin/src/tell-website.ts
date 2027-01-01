/** Tells the website that something changed, so visitors don't have to wait for it. */
import { languagesOf, pathIn, type Config } from '@lampion-cms/core';

/**
 * `type` is the type of content that changed, `slugs` are the addresses of the item, old ones too.
 * Never fails, because the change itself is saved.
 */
export type TellWebsite = (type: string, slugs?: readonly string[]) => Promise<void>;

/**
 * For a website that has the address `/lampion/refresh`, such as one with `@lampion-cms/next`.
 * Nothing secret goes along, and no login. When it doesn't work, the website finds the change
 * by itself a little later.
 */
export const tellWebsiteAt = (website: string, config: Config): TellWebsite => async (type, slugs = []) => {
  try {
    const answer = await fetch(new URL('/lampion/refresh', website), { method: 'POST', body: type, credentials: 'omit', signal: AbortSignal.timeout(5000) });
    if (!answer.ok) return console.warn(`Lampion: the website answered ${answer.status} to "refresh".`);
  } catch (error) {
    return console.warn('Lampion: the website did not answer to "refresh".', error);
  }
  // The website makes a page again when someone visits it, and that visitor still gets the old one.
  // So the admin goes first. Nobody waits for this, and the answers aren't used.
  for (const path of pathsToVisit(config, type, slugs)) {
    fetch(new URL(path, website), { mode: 'no-cors', credentials: 'omit', cache: 'no-store', keepalive: true }).catch(() => {});
  }
};

/**
 * Where a change can show: the item itself, every fixed page, because those have the lists, and what
 * search engines and visitors search in. Something that is now only for members has to leave those too.
 */
export function pathsToVisit(config: Config, type: string, slugs: readonly string[]): string[] {
  const paths = languagesOf(config).flatMap((language) => [
    ...(config.types[type]?.amount === 'many' ? slugsIn(language, slugs).map((slug) => pathIn(config, config.types[type]!, language, slug)) : []),
    ...Object.values(config.types).map((one) => (one.amount === 'one' ? pathIn(config, one, language, null) : null)),
  ]);
  const lists = ['/sitemap.xml', ...languagesOf(config).map((language) => `/lampion/search/${language}`)];
  return [...new Set([...paths.filter((path) => path !== null), ...lists])];
}

/** A slug without a language in front also counts for a language that has no slug of its own. */
const slugsIn = (language: string, slugs: readonly string[]): string[] =>
  slugs.flatMap((slug) => (!slug.includes('/') ? [slug] : slug.startsWith(`${language}/`) ? [slug.slice(language.length + 1)] : []));
