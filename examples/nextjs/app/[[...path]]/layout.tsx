import { Preview } from '@lampion-cms/next/preview';
import type { Params } from '@lampion-cms/next';
import type { Metadata } from 'next';
import Link from 'next/link';
import type { ReactNode } from 'react';
import config from '../../../bike-shop/lampion.config.ts';
import '../../../no-framework/website.css';
import '../search.css';
import { wordsIn } from '../../../no-framework/words.ts';
import { lampion, admin } from '../../lampion.ts';
import { Search } from '../Search.tsx';
import { show } from '../preview.tsx';
import { Menu } from '../Menu.tsx';

/** For when a page isn't there. Every other page has its own. */
export const metadata: Metadata = { title: config.site.name };

const PAGES = ['home', 'repairs', 'about', 'contact', 'bikesPage', 'newsPage'] as const;

export default async function Layout({ params, children }: { params: Params; children: ReactNode }) {
  const { lang, dir } = await lampion.language(params);
  const words = wordsIn(lang);
  const home = await lampion.one('home', lang);
  // A page that isn't in this language isn't in the menu either.
  const pages = await Promise.all(PAGES.map(async (name) => [(await lampion.one(name, lang))?.path, words.pages[name]] as const));
  const links = pages.flatMap(([path, label]) => (path ? [[path, label] as const] : []));
  // Only members can see this page, so Lampion doesn't say here whether it exists. It is only in English.
  if (lang === 'en') links.push(['/club', words.club]);
  return (
    <html lang={lang} dir={dir}>
      <body>
        {home?.fields.notice && <p id="notice">{home.fields.notice}</p>}
        <header>
          <Link href={home?.path ?? '/'}><b>Kade Cycles</b></Link>
          <Menu label={words.menu} links={links} />
          <Search language={lang} words={words.search} />
        </header>
        <main>
          <Preview admin={admin} show={show}>{children}</Preview>
        </main>
      </body>
    </html>
  );
}
