import { Preview } from '@lampion-cms/next/preview';
import type { Params } from '@lampion-cms/next';
import Link from 'next/link';
import type { ReactNode } from 'react';
import '../../../no-framework/website.css';
import { lampion, admin } from '../../lampion.ts';
import { show } from '../preview.tsx';
import { Menu } from '../Menu.tsx';

const MENU = [['/', 'Home'], ['/repairs', 'Repairs'], ['/about', 'About us'], ['/contact', 'Contact'], ['/bikes', 'Bikes'], ['/news', 'News'], ['/club', 'Club']] as const;

export default async function Layout({ params, children }: { params: Params; children: ReactNode }) {
  const home = await lampion.one('home');
  return (
    <html {...(await lampion.language(params))}>
      <body>
        {home?.fields.notice && <p id="notice">{home.fields.notice}</p>}
        <header>
          <Link href="/"><b>Kade Cycles</b></Link>
          <Menu links={MENU} />
        </header>
        <main>
          <Preview admin={admin} show={show}>{children}</Preview>
        </main>
      </body>
    </html>
  );
}
