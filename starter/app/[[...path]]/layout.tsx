import type { Params } from '@lampion-cms/next';
import { Preview } from '@lampion-cms/next/preview';
import type { Metadata } from 'next';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { lampion } from '../../lampion.ts';
import config from '../../lampion.config.ts';
import { adminAddress } from '../../project.ts';
import { Menu } from '../Menu.tsx';
import { Search } from '../Search.tsx';
import { show } from '../preview.tsx';
import '../website.css';

/** For when a page isn't there. Every other page has its own. */
export const metadata: Metadata = { title: config.site.name };

const MENU = [['/', 'Home'], ['/about', 'About us'], ['/news', 'News'], ['/contact', 'Contact']] as const;

const SEARCH = { label: 'Search', none: 'Nothing found. Try another word.', failed: 'Searching doesn’t work right now.', count: { one: 'page found', other: 'pages found' } };

export default async function Layout({ params, children }: { params: Params; children: ReactNode }) {
  const { lang, dir } = await lampion.language(params);
  return (
    <html lang={lang} dir={dir}>
      <body>
        <header>
          <Link href="/"><b>{config.site.name}</b></Link>
          <Menu links={MENU} />
          <Search language={lang} words={SEARCH} />
        </header>
        <main>
          <Preview admin={adminAddress} show={show}>{children}</Preview>
        </main>
      </body>
    </html>
  );
}
