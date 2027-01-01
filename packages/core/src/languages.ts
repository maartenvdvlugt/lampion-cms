/**
 * The languages and regions of a website, and the addresses that go with them.
 *
 * A language is a tag such as "nl", "nl-BE" or "ar". The main language is where content is
 * first written. A website with one language has no others, and nothing here matters to it.
 */
import type { Config, ContentType } from './config.ts';

/** Also in `validContent` in firestore.rules. */
export const LANGUAGE = /^[a-z]{2,3}(?:-[A-Za-z0-9]{2,8})*$/;

/** The main language first, then the others in the order of the config. */
export const languagesOf = ({ site }: Config): string[] => [
  site.language,
  ...Object.keys(site.otherLanguages ?? {}),
];

/** "nl-BE" and "nl-NL" are written the same way. Simplified and traditional Chinese aren't. */
function written(language: string): string {
  const { language: name, script } = new Intl.Locale(language).maximize();
  return `${name}-${script}`;
}
export const sameLanguage = (a: string, b: string): boolean => written(a) === written(b);

/**
 * The language that fills the gaps: with "nl-NL" and "nl-BE", Belgium only needs what is
 * different there. Undefined when this is the first one in its language.
 */
export function baseOf(config: Config, language: string): string | undefined {
  const all = languagesOf(config);
  return all.slice(0, Math.max(0, all.indexOf(language))).find((other) => sameLanguage(other, language));
}

/** Such as "NL". Undefined when the config doesn't say it. */
export const countryOf = ({ site }: Config, language: string): string | undefined =>
  new Intl.Locale(language).region ??
  site.otherLanguages?.[language]?.country ??
  site.country ??
  new Intl.Locale(site.language).region;

/** For dates and numbers. "en" on a website from "nl-NL" means English as used in the Netherlands. */
export function localeOf(config: Config, language: string): string {
  const region = countryOf(config, language);
  return region === undefined ? language : new Intl.Locale(language, { region }).toString();
}

export const currencyOf = ({ site }: Config, language: string): string | undefined =>
  site.otherLanguages?.[language]?.currency ?? site.currency;

const RIGHT_TO_LEFT = new Set(['Adlm', 'Arab', 'Hebr', 'Mand', 'Nkoo', 'Rohg', 'Samr', 'Syrc', 'Thaa']);
/** For the `dir` attribute of a page. */
export const directionOf = (language: string): 'ltr' | 'rtl' =>
  RIGHT_TO_LEFT.has(new Intl.Locale(language).maximize().script ?? '') ? 'rtl' : 'ltr';

/** What addresses in this language start with: "" for the main language, "/nl-be" for "nl-BE". */
export const prefixOf = ({ site }: Config, language: string): string =>
  language === site.language ? '' : `/${language.toLowerCase()}`;

/** The address on the website: "/contact", "/de/kontakt" or "/de/news/neuer-laden". */
export function pathIn(config: Config, type: ContentType, language: string, slug: string | null): string | null {
  const base = baseOf(config, language);
  const path = type.paths?.[language] ?? (base === undefined ? undefined : type.paths?.[base]) ?? type.path;
  if (path === undefined) return null;
  const whole = prefixOf(config, language) + path.replace(':slug', slug ?? '');
  return encodeURI(whole.length > 1 ? whole.replace(/\/$/, '') : whole);
}

/** Where visitors log in: "/account" or "/de/account". Null on a website without logins for visitors. */
export const accountPath = (config: Config, language: string): string | null =>
  config.visitors === undefined ? null : encodeURI(prefixOf(config, language) + config.visitors.account);

/** Finds the language in an address, and the rest of it: "/de/kontakt" is "de" and "/kontakt". */
export function languageOfPath(config: Config, path: string): { language: string; path: string } {
  for (const language of Object.keys(config.site.otherLanguages ?? {})) {
    const prefix = prefixOf(config, language);
    if (path === prefix || path.startsWith(`${prefix}/`)) {
      return { language, path: path.slice(prefix.length) || '/' };
    }
  }
  return { language: config.site.language, path };
}

/**
 * For `<link rel="alternate" hreflang="…" href="…">`, so search engines send people to
 * their own language. Empty when the item is in one language.
 */
export function alternatesOf(
  config: Config,
  item: { languages: readonly { language: string; path: string | null }[] },
): { hreflang: string; href: string }[] {
  const found = item.languages.flatMap(({ language, path }) =>
    path === null ? [] : [{ hreflang: language, href: new URL(path, config.site.url).href }],
  );
  if (found.length < 2) return [];
  const main = found.find(({ hreflang }) => hreflang === config.site.language);
  return main ? [...found, { hreflang: 'x-default', href: main.href }] : found;
}

/** A to Z the way people in this language expect it. */
export const inTitleOrder = <T extends { title: string }>(items: readonly T[], language: string): T[] => {
  const { compare } = new Intl.Collator(language, { numeric: true });
  return items.toSorted((a, b) => compare(a.title, b.title));
};
