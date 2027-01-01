'use client';
/** Search for visitors. What it looks like is up to you: see app/Search.tsx in the example. */
import { search, type Found, type SearchPage } from '@lampion-cms/search';
import { useEffect, useMemo, useState } from 'react';

export type { Found, Piece } from '@lampion-cms/search';

export interface Search {
  /** The pages with all the words, the best ones first. */
  results: Found[];
  /** `failed` when the texts of the website didn't arrive. Typing another letter tries again. */
  state: 'nothing typed' | 'loading' | 'ready' | 'failed';
}

// One per language, for as long as the visitor is on the website.
const files = new Map<string, Promise<SearchPage[]>>();
function load(language: string): Promise<SearchPage[]> {
  const known = files.get(language);
  if (known) return known;
  const file = fetch(`/lampion/search/${language}`).then((answer) => {
    if (!answer.ok) throw new Error(`The website answered ${answer.status}.`);
    return answer.json() as Promise<SearchPage[]>;
  });
  files.set(language, file);
  file.catch(() => files.delete(language));
  return file;
}

/** Nothing is loaded until someone types. `language` is the one of the page they are on. */
export function useSearch(query: string, language: string): Search {
  const [file, setFile] = useState<{ language: string; pages: SearchPage[] | null }>();
  const isTyped = query.trim() !== '';

  useEffect(() => {
    if (!isTyped) return;
    let gone = false;
    load(language).then(
      (pages) => gone || setFile({ language, pages }),
      () => gone || setFile({ language, pages: null }),
    );
    return () => {
      gone = true;
    };
  }, [isTyped, language, query]);

  const loaded = file?.language === language ? file : undefined;
  const results = useMemo(() => (loaded?.pages ? search(loaded.pages, query) : []), [loaded, query]);
  return { results, state: !isTyped ? 'nothing typed' : loaded === undefined ? 'loading' : loaded.pages ? 'ready' : 'failed' };
}
