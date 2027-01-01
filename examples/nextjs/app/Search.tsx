'use client';
import { useSearch } from '@lampion-cms/next/search';
import Link from 'next/link';
import { useId, useState } from 'react';

export interface SearchWords {
  label: string;
  none: string;
  failed: string;
  count: Record<'one' | 'other', string>;
}

/** A search field, with the pages that were found right below it. */
export function Search({ language, words }: { language: string; words: SearchWords }) {
  const [query, setQuery] = useState('');
  const { results, state } = useSearch(query, language);
  const id = useId();
  const says =
    state === 'failed' ? words.failed
    : state !== 'ready' ? ''
    : results.length === 0 ? words.none
    : `${results.length} ${results.length === 1 ? words.count.one : words.count.other}`;
  return (
    <search className="search" onKeyDown={({ key }) => key === 'Escape' && setQuery('')}>
      <label htmlFor={id}>{words.label}</label>
      <input id={id} type="search" autoComplete="off" value={query} onChange={({ target }) => setQuery(target.value)} />
      {/* Always there, so a screen reader notices when the words change. */}
      <p role="status">{says}</p>
      {results.length > 0 && (
        <ul>
          {results.map(({ path, title, excerpt }) => (
            <li key={path}>
              <Link href={path} onClick={() => setQuery('')}>{title}</Link>
              <p>{excerpt.map(({ text, found }, i) => (found ? <mark key={i}>{text}</mark> : text))}</p>
            </li>
          ))}
        </ul>
      )}
    </search>
  );
}
