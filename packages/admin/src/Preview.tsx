/** The website with something visitors don't see: changes that aren't published, or an old version. */
import { givePreview, pageShowing, type Version } from '@lampion-cms/core';
import { ExternalLink, Eye, Send } from 'lucide-react';
import { useEffect, useReducer, useRef, useState, type ReactNode } from 'react';
import type { Desk } from './desk.ts';
import type { Page, PageState } from './editing.ts';
import { copyOf, shownAt, together, type Copy } from './previewing.ts';
import { to } from './route.ts';
import { useSetup } from './setup.ts';
import { momentOf } from './texts.ts';
import { Go, Loading, Title, useName, usePage, WhenLoaded } from './ui.tsx';

/** A link to the preview while there is something to preview, and otherwise to the website. */
export function PreviewOr({ page, kind = 'plain', className, language }: { page: Page; kind?: 'plain' | 'text'; className?: string; language?: string }) {
  const { config, website, t } = useSetup();
  const { changes, live, values, languages } = usePage(page);
  const other = languages.find((one) => one.language === language);
  // A new address isn't on the website yet, so a visit goes to the old one.
  const hasNews = other ? other.changes.length + changes.length > 0 : changes.length > 0;
  const isThere = other ? (hasNews ? other.isIn : other.isLive) : true;
  const slug = other ? (hasNews ? other.slug : other.liveSlug) : hasNews ? values.slug : live?.slug;
  const path = isThere ? shownAt(config, page.type, slug, language) : null;
  const look = { kind, ...(className && { className }) };
  // Not on any page, or not yet.
  if (path === null) return null;
  // The preview can't show what is only for members on a page that everyone can see.
  if (pageShowing(config, page.type) !== undefined && page.audience !== 'public') return null;
  if (hasNews) return <Go href={to.preview(page, language)} icon={Eye} {...look}>{t.preview.title}</Go>;
  return live ? <Go href={new URL(path, website).href} icon={ExternalLink} outside {...look}>{t.preview.view}</Go> : null;
}

/**
 * What has no page of its own is in the preview of the page that shows it. So that page goes along with
 * everything on it that isn't published. Reads those lists, and only when someone opens a preview.
 */
function useTogether(desk: Desk) {
  const { config } = useSetup();
  const [, again] = useReducer((count: number) => count + 1, 0);
  const lists = desk.lists.filter(({ type }) => config.types[type]?.path === undefined);
  useEffect(() => {
    const stop = desk.subscribe(again);
    desk.watch(...lists);
    return stop;
  }, [desk]);
  const others = (page: Page): Copy[] => [
    ...together(config, lists.flatMap((list) => list.getState().rows).filter(({ id }) => id !== page.id)),
    ...desk.pages.filter((one) => one !== page && config.types[one.type]?.path === undefined && one.audience === 'public' && one.state.toPublish > 0).map((one) => one.preview()),
  ];
  return {
    loaded: lists.every((list) => list.getState().loaded),
    names: (page: Page) => others(page).map(({ data }) => data.title.trim()).filter(Boolean),
    /** What to give for this page or item. `copy` is the version to show, and otherwise the newest. */
    give(page: Page, copy = page.preview()) {
      const shownOn = desk.pages.find(({ type }) => type === pageShowing(config, page.type));
      return shownOn ? { ...shownOn.preview(), together: [copy, ...others(page)] } : { ...copy, together: others(page) };
    },
  };
}

export function Preview({ page, desk, language }: { page: Page; desk: Desk; language?: string }) {
  const { config, t } = useSetup();
  const { loaded, names, give } = useTogether(desk);
  const also = (all: string[]) => {
    const shown = all.length > 4 ? [...all.slice(0, 3), t.preview.more(all.length - 3)] : all;
    return shown.length > 0 ? t.preview.also(new Intl.ListFormat(t.locale).format(shown)) : '';
  };
  const slugOf = ({ values, languages }: PageState) => (language ? languages.find((one) => one.language === language)?.slug : values.slug);
  return (
    <WhenLoaded page={page}>
      {() =>
        loaded ? (
          <Website page={page} path={shownAt(config, page.type, slugOf(page.state), language)} title={t.preview.title} says={[t.preview.notYet, also(names(page))].join(' ')} give={() => give(page)}>
            <Go href={to.check(page)} icon={Send}>
              {t.check.checkAndPublish}
            </Go>
            <Go href={language ? to.translate(page, language) : to.edit(page)}>{t.check.keepEditing}</Go>
          </Website>
        ) : (
          <Loading />
        )
      }
    </WhenLoaded>
  );
}

export function OldVersion({ page, desk, id }: { page: Page; desk: Desk; id: string }) {
  const { config, t } = useSetup();
  const { give } = useTogether(desk);
  const [version, setVersion] = useState<Version | null>();
  useEffect(() => {
    page.version(id).then(setVersion, () => setVersion(null));
  }, [page, id]);
  const back = <Go href={to.history(page)}>{t.history.back}</Go>;
  if (version === undefined) return <Loading />;
  if (version === null) {
    return (
      <main className="door">
        <Title>{t.preview.gone}</Title>
        {back}
      </main>
    );
  }
  const copy = copyOf(page.id, version);
  return (
    <Website page={page} path={shownAt(config, page.type, version.slug)} title={t.preview.old(momentOf(t, version.publishedAt))} says={t.preview.notVisible} give={() => (pageShowing(config, page.type) === undefined ? copy : give(page, copy))}>
      {back}
    </Website>
  );
}

interface WebsiteProps {
  page: Page;
  path: string | null;
  title: string;
  says: string;
  give: () => Copy & { together?: Copy[] };
  children: ReactNode;
}
function Website({ page, path, title, says, give, children }: WebsiteProps) {
  const { website, t } = useSetup();
  const frame = useRef<HTMLIFrameElement>(null);
  const [answer, setAnswer] = useState<'waiting' | 'asked' | 'silent'>('waiting');
  const name = useName(page);
  const address = new URL(path ?? '/', website).href;

  useEffect(() => {
    if (!frame.current) return;
    const stop = givePreview(frame.current, website, give, () => setAnswer('asked'));
    // Set here and not in the HTML, so the website never asks before we listen.
    frame.current.src = address;
    const timer = setTimeout(() => setAnswer((old) => (old === 'waiting' ? 'silent' : old)), 8000);
    return () => {
      stop();
      clearTimeout(timer);
    };
  }, [address, website]);

  return (
    <div className="preview">
      <header>
        <Eye className="ic" aria-hidden />
        <div>
          <Title>{title}</Title>
          <p>{says}</p>
        </div>
        {children}
      </header>
      {answer === 'silent' && (
        <p className="err" role="alert">
          {t.preview.silent(location.origin)}
        </p>
      )}
      {/* The website may run its own code, but can't send the admin to another address. */}
      <iframe ref={frame} title={t.preview.of(title, name)} sandbox="allow-scripts allow-same-origin allow-forms allow-popups" />
    </div>
  );
}
