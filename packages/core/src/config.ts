/**
 * `lampion.config.ts` is the one file in which a developer describes the content.
 * The admin builds its screens from it, and the website reads content with it.
 */
import type { Fields } from './fields.ts';

/** In version 1 content is for everyone, or for visitors who are logged in. */
export type KnownAudience = 'public' | 'members';

export interface ContentType<F extends Fields = Fields> {
  /** What the editor sees: "Contact" for one page, "News" for many. */
  label: string;
  /** What you can change there, in a few words. Shown under the label. */
  about?: string;
  /** `one` is a fixed page such as Contact. `many` is a list such as news posts. */
  amount: 'one' | 'many';
  /**
   * The address on the website: "/contact", or "/news/:slug" for many.
   * Leave it out for content without a page of its own, such as reviews.
   */
  path?: string;
  /**
   * The part of the website this belongs to. Later roles can be limited to a section.
   * Without it, fixed pages are in "pages" and a list is in a section with its own name.
   */
  section?: string;
  /** Who may see a new item, until the editor changes it. Without it: everyone. */
  audience?: KnownAudience;
  /**
   * The order of a list on the website.
   *
   * - `{ field: 'date', first: 'highest' }`: by a field, here with the newest date first.
   * - `'title'`: from A to Z. This is the default.
   * - `'by hand'`: the editor decides. For lists of up to a few hundred items.
   */
  order?: Order;
  fields: F;
}

export type Order = 'title' | 'by hand' | { field: string; first: 'highest' | 'lowest' };

export type ContentTypes = Readonly<Record<string, ContentType>>;

export interface Config<T extends ContentTypes = ContentTypes> {
  site: {
    name: string;
    /** The address of the website, such as "https://kadecycles.example". */
    url: string;
    /** The language of the content, such as "en" or "nl". */
    language: string;
  };
  types: T;
}

/** Type names and sections are stored with the content and used in the security rules. */
export const NAME = /^[a-z][a-zA-Z0-9]{0,39}$/;
const PATH = /^\/(?:[a-z0-9-]+(?:\/[a-z0-9-]+)*)?$/;
const PATH_WITH_SLUG = /^(?:\/[a-z0-9-]+)*\/:slug$/;

/** Checks the config and gives it back. A mistake stops the build with an explanation. */
export function defineConfig<const T extends ContentTypes>(config: Config<T>): Config<T> {
  const mistakes: string[] = [];
  const paths = new Map<string, string>();

  if (!URL.canParse(config.site.url) || !/^https?:$/.test(new URL(config.site.url).protocol)) {
    mistakes.push(`site.url is "${config.site.url}", but must be a full address such as "https://example.com".`);
  }
  for (const [name, type] of Object.entries(config.types)) {
    const at = `types.${name}`;
    if (!NAME.test(name)) {
      mistakes.push(`${at}: use a name that starts with a small letter and has only letters and numbers, such as "newsPost".`);
    }
    if (type.section !== undefined && !NAME.test(type.section)) {
      mistakes.push(`${at}.section is "${type.section}": use letters and numbers only, such as "news".`);
    }
    if (type.path !== undefined) {
      if (type.amount === 'one' && !PATH.test(type.path)) {
        mistakes.push(`${at}.path is "${type.path}", but must look like "/contact".`);
      }
      if (type.amount === 'many' && !PATH_WITH_SLUG.test(type.path)) {
        mistakes.push(`${at}.path is "${type.path}", but must end in ":slug", such as "/news/:slug".`);
      }
      const other = paths.get(type.path);
      if (other !== undefined) mistakes.push(`${at}.path is the same as the path of "${other}".`);
      paths.set(type.path, name);
    }
    if (type.order !== undefined && type.amount === 'one') {
      mistakes.push(`${at}.order only works for a type with amount "many".`);
    }
    if (typeof type.order === 'object') {
      const kind = Object.hasOwn(type.fields, type.order.field) ? type.fields[type.order.field]?.kind : undefined;
      if (kind !== 'date' && kind !== 'number' && kind !== 'text') {
        mistakes.push(`${at}.order uses "${type.order.field}", but that must be a date, number or text field of this type.`);
      }
    }
    checkFieldNames(type.fields, `${at}.fields`, mistakes);
  }
  if (mistakes.length > 0) {
    throw new Error(`lampion.config.ts has ${mistakes.length === 1 ? 'a mistake' : 'mistakes'}:\n- ${mistakes.join('\n- ')}`);
  }
  return config;
}

function checkFieldNames(fields: Fields, at: string, mistakes: string[]): void {
  for (const [name, field] of Object.entries(fields)) {
    if (!NAME.test(name)) {
      mistakes.push(`${at}.${name}: use a name that starts with a small letter and has only letters and numbers.`);
    }
    if (field.kind === 'list') {
      if (Object.hasOwn(field.fields, 'id')) {
        mistakes.push(`${at}.${name}.fields.id: "id" is used by Lampion itself. Choose another name.`);
      }
      checkFieldNames(field.fields, `${at}.${name}.fields`, mistakes);
    }
  }
}

export const sectionOf = (name: string, type: ContentType): string =>
  type.section ?? (type.amount === 'one' ? 'pages' : name);
