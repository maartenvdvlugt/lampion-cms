'use client';
/**
 * Shows a page that only members may see, after the page itself has loaded. The website is made
 * without a login, so it can't know that the page exists: its HTML is the one for "not found".
 */
import { accountPath, languageOfPath, type Config } from '@lampion-cms/core';
import type { AccountTexts, Connection } from '@lampion-cms/visitors';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useState, type ReactNode } from 'react';
import { useVisitor } from './visitor.ts';

/** What a member gets to see, or null when there is nothing for them at this address. */
export type ShowForMember = (token: string, path: string) => Promise<{ title: string; page: ReactNode } | null>;

export interface MembersOnlyProps {
  connection: Connection;
  /** The part of the config about languages and the account page. */
  config: Config;
  /** Where the config says that everything is for members, such as "/club" and "/club/". */
  places: readonly string[];
  /** By language. */
  texts: Readonly<Record<string, AccountTexts>>;
  show: ShowForMember;
  /** What to say when nothing is at this address. */
  children: ReactNode;
}

type Shown = { path: string; who: string } & ({ title: string; page: ReactNode } | { page: null } | { failed: true });

export function MembersOnly({ connection, config, places, texts, show, children }: MembersOnlyProps) {
  const path = usePathname();
  const { language } = languageOfPath(config, path);
  const t = texts[language]!;
  const { visitors, visitor } = useVisitor(connection, language);
  const [shown, setShown] = useState<Shown>();
  const [tries, setTries] = useState(0);
  // Who it is, and not only whether there is someone: another member can log in after this one.
  const who = visitor?.status === 'member' ? visitor.email : null;
  const isMember = who !== null;
  // Nothing of it may stay on the screen of who logs out, also in another window.
  const now = isMember && shown?.path === path && shown.who === who ? shown : undefined;

  useEffect(() => {
    if (who === null || !visitors) return setShown(undefined);
    let isGone = false;
    const load = async () => {
      const token = await visitors.token();
      return token === null ? null : await show(token, path);
    };
    load().then(
      (found) => !isGone && setShown({ path, who, ...(found ?? { page: null }) }),
      () => !isGone && setShown({ path, who, failed: true }),
    );
    return () => {
      isGone = true;
    };
  }, [who, visitors, show, path, tries]);

  // The page for "not found" has no title of its own.
  const title = (words: string) => <title>{`${words} | ${config.site.name}`}</title>;
  if (visitor === undefined || (isMember && !now)) return <>{title(t.loading)}<p role="status">{t.loading}</p></>;
  if (now && 'failed' in now) {
    return (
      <div role="alert">
        {title(t.failed)}
        <p>{t.failed}</p>
        <button type="button" onClick={() => (setShown(undefined), setTries(tries + 1))}>
          {t.tryAgain}
        </button>
      </div>
    );
  }
  if (now) {
    return 'title' in now ? (
      <>
        {title(now.title)}
        {now.page}
      </>
    ) : children;
  }

  const isPlace = places.some((place) => (place.endsWith('/') ? path.startsWith(place) : path === place));
  const account = (
    <Link href={`${accountPath(config, language)}?to=${encodeURIComponent(path)}`} prefetch={false}>
      {visitor ? t[visitor.status === 'unconfirmed' ? 'confirm' : visitor.status] : t.logIn}
    </Link>
  );
  return isPlace ? (
    <>
      {title(t.forMembers)}
      <h1>{t.forMembers}</h1>
      <p>{account}</p>
    </>
  ) : (
    <>
      {children}
      <p>
        {t.maybeForMembers} {account}
      </p>
    </>
  );
}
