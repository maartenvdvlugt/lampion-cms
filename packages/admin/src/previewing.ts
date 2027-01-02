/** What goes to the website for a preview: a page, with the drafts of what has no page of its own. */
import { MAX_TOGETHER, pageShowing, type Config, type Draft, type PreviewContent, type Published, type Version } from '@lampion-cms/core';
import { changesOf, pathOf } from './content.ts';
import type { Row } from './desk.ts';

export interface Copy {
  id: string;
  data: PreviewContent;
}

/** Without who wrote it and when, because the website doesn't need that. */
export const copyOf = (id: string, { type, section, audience, slug, title, searchTitle, description, fields, translations }: Draft | Version): Copy => ({
  id,
  data: { type, section, audience, slug, title, searchTitle, description, fields, translations },
});

/** Where something is on the website. What has no page of its own is on the page that shows it. */
export function shownAt(config: Config, type: string, slug: unknown, language?: string): string | null {
  const page = pageShowing(config, type);
  return page === undefined ? pathOf(config, type, slug, language) : pathOf(config, page, null, language);
}

/** A website in Next.js doesn't accept more than 1 MB, and the page itself has to fit too. */
const MAX_SIZE = 500_000;

/**
 * Which drafts go along with a page: what differs from the website and has no page of its own.
 * Never what is for members, because the preview shows what every visitor will see.
 */
export function together(config: Config, all: readonly Pick<Row, 'id' | 'draft' | 'live'>[]): Copy[] {
  let size = 0;
  return all
    .filter(({ id, draft, live }) => isNew(config, id, draft, live))
    .map(({ id, draft }) => copyOf(id, draft))
    .filter((copy) => (size += JSON.stringify(copy).length) < MAX_SIZE)
    .slice(0, MAX_TOGETHER);
}
const isNew = (config: Config, id: string, draft: Draft, live: Published | null): boolean =>
  config.types[draft.type] !== undefined &&
  config.types[draft.type]!.path === undefined &&
  draft.audience === 'public' &&
  (draft.deletedAt ?? null) === null &&
  (live === null || changesOf(config, { id, type: draft.type }, draft, live).toPublish > 0);
