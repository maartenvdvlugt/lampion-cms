/**
 * Content without a page of its own, such as reviews, in the preview of the page that shows it.
 *
 * The admin sends the drafts along with the page. They come from a browser, so they can be anything.
 * Use them only for the answer to whoever sent them, and never keep them.
 */
import type { Config } from './config.ts';
import { parseItem, type Item } from './items.ts';
import { inTitleOrder } from './languages.ts';
import type { PreviewContent } from './preview.ts';
import { isObject } from './problems.ts';

export interface Copy {
  id: string;
  data: Record<string, unknown> | PreviewContent;
}

/** More isn't sent and isn't read. */
export const MAX_TOGETHER = 100;

const hasNoPage = (config: Config, name: unknown): name is string =>
  typeof name === 'string' && Object.hasOwn(config.types, name) && config.types[name]!.path === undefined;

/** The page that shows what has no page of its own: `shownOn` in the config, or else the home page. */
export function pageShowing(config: Config, name: string): string | undefined {
  if (!hasNoPage(config, name)) return undefined;
  return config.types[name]!.shownOn ?? Object.keys(config.types).find((other) => config.types[other]!.path === '/');
}

/** The drafts that came along with a preview. Only what has no page of its own, and isn't for members. */
export function togetherIn(config: Config, given: unknown): Copy[] {
  const together = isObject(given) && Array.isArray(given.together) ? (given.together as unknown[]) : [];
  return together.slice(0, MAX_TOGETHER).flatMap((one) => {
    if (!isObject(one) || typeof one.id !== 'string' || !isObject(one.data)) return [];
    return one.data.audience === 'public' && hasNoPage(config, one.data.type) ? [{ id: one.id, data: one.data }] : [];
  });
}

/** The items of one type as they will be when these drafts are published. `items` is in the order of the website. */
export function withDrafts<I extends { id: string; title: string; fields: object }>(config: Config, name: string, items: readonly I[], drafts: readonly Copy[], language: string): I[] {
  const own = drafts.filter(({ data }) => data.type === name);
  if (own.length === 0) return [...items];
  const read = ({ id, data }: Copy) => parseItem(config, id, data, language).item as Item | null as I | null;
  const changed = new Map(own.map((draft) => [draft.id, read(draft)]));
  const known = new Set(items.map(({ id }) => id));
  const all = [...items.map((item) => (changed.has(item.id) ? changed.get(item.id) : item)), ...own.filter(({ id }) => !known.has(id)).map(({ id }) => changed.get(id))];
  const there = all.filter((item): item is I => item !== null && item !== undefined);
  const order = config.types[name]?.order ?? 'title';
  // What is new comes last in a list that is ordered by hand, as on the website.
  if (order === 'by hand') return there;
  if (order === 'title') return inTitleOrder(there, language);
  const value = (item: I) => {
    const one = (item.fields as Record<string, unknown>)[order.field] ?? '';
    return typeof one === 'string' ? one.trim().toLowerCase() : Number(one);
  };
  const sign = order.first === 'highest' ? -1 : 1;
  return there.toSorted((a, b) => {
    const [x, y] = [value(a), value(b)];
    // The database puts numbers before texts.
    return x === y ? 0 : sign * ((typeof x === typeof y ? x < y : typeof x === 'number') ? -1 : 1);
  });
}
