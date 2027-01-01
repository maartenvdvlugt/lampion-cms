import type { Params } from '@lampion-cms/next';
import { Preview } from '@lampion-cms/next/preview';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { lampion } from '../../lampion.ts';
import config from '../../lampion.config.ts';
import { adminAddress } from '../../project.ts';
import { Menu } from '../Menu.tsx';
import { show } from '../preview.tsx';
import '../website.css';

const MENU = [['/', 'Home'], ['/about', 'About us'], ['/news', 'News'], ['/contact', 'Contact']] as const;

export default async function Layout({ params, children }: { params: Params; children: ReactNode }) {
  return (
    <html {...(await lampion.language(params))}>
      <body>
        <header>
          <Link href="/"><b>{config.site.name}</b></Link>
          <Menu links={MENU} />
        </header>
        <main>
          <Preview admin={adminAddress} show={show}>{children}</Preview>
        </main>
      </body>
    </html>
  );
}
