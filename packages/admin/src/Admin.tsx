/** The frame around every screen: side menu on a computer, bottom menu on a phone. */
import { signOut } from 'firebase/auth';
import { Accessibility as Person, ExternalLink, FileText, LayoutList, LifeBuoy, Image, LogOut, Menu, Newspaper, Settings as Cog, Users } from 'lucide-react';
import { useEffect, useMemo, useState, type MouseEvent, type ReactNode } from 'react';
import { can, languagesOf, ROLES } from '@lampion-cms/core';
import { Accessibility, ReportProvider, TipCount } from './Accessibility.tsx';
import { Check } from './Check.tsx';
import { isFixed } from './content.ts';
import { Desk } from './desk.ts';
import { EmailScreen } from './Email.tsx';
import { Edit } from './Edit.tsx';
import type { Page } from './editing.ts';
import { Help } from './Help.tsx';
import { History } from './History.tsx';
import { ListScreen, type News } from './Lists.tsx';
import { Media } from './Media.tsx';
import { watchProject, type Project } from './media-data.ts';
import { deleteOld, timeAtFirebase, watchFormSettings, watchNew, type FormSettings } from './messages-data.ts';
import { Messages, MessagesLink } from './Messages.tsx';
import { People } from './People.tsx';
import { Pages } from './Pages.tsx';
import { Translate } from './Translate.tsx';
import { Waiting } from './Visitors.tsx';
import { watchWaiting, type Visitor } from './visitors-data.ts';
import { OldVersion, Preview } from './Preview.tsx';
import { ChooseLanguage } from './language.tsx';
import { Report } from './report.ts';
import { readRoute, to, useHash } from './route.ts';
import { DeskProvider } from './Related.tsx';
import { MeProvider, useSetup } from './setup.ts';
import { Settings } from './Settings.tsx';
import { saveLanguage } from './store.ts';
import { Action, Brand, Go, Title, usePage } from './ui.tsx';

type NewsOf = { what: 'published'; version: string } | { what: 'off' | 'deleted' | 'back' };

/** On a phone you get to these screens through the menu, so that stays marked. */
const IN_MENU: readonly string[] = ['people', 'settings', 'email', 'accessibility', 'help'];

export function Admin({ uid, role }: { uid: string; role: string }) {
  const isOwner = role === 'owner';
  /** Only hides what won't work. The security rules decide. */
  const mayReadMessages = (role === 'owner' || role === 'editor') && can(ROLES[role], 'messages.manage');
  const { auth, config, db, storage, t, tellWebsite } = useSetup();
  const hasMessages = mayReadMessages && Object.keys(config.forms ?? {}).length > 0;
  const desk = useMemo(() => new Desk(db, config, uid, tellWebsite), [config, db, uid, tellWebsite]);
  const { pages, lists } = desk;
  const report = useMemo(() => new Report(db, config, desk), [db, config, desk]);
  const hash = useHash();
  const route = readRoute(hash, pages.map(({ id }) => id), lists.map(({ type }) => type), isOwner, hasMessages);
  const open = 'place' in route ? desk.page(route.place) : undefined;
  const list = desk.list('place' in route ? route.place.type : route.screen === 'list' ? route.list : '');
  /** What just happened to a page or item, until the editor goes somewhere else. */
  const [news, setNews] = useState<News>();
  const [project, setProject] = useState<Project>();
  useEffect(() => watchProject(db, setProject), [db]);
  /** Visitors who want to become a member. */
  const [waiting, setWaiting] = useState<readonly Visitor[]>([]);
  const hasVisitors = isOwner && config.visitors !== undefined;
  useEffect(() => (hasVisitors ? watchWaiting(db, setWaiting) : undefined), [db, hasVisitors]);
  const [forms, setForms] = useState<FormSettings>();
  const [newMessages, setNewMessages] = useState(0);
  useEffect(() => {
    if (!hasMessages) return;
    const stops = [watchFormSettings(db, setForms), watchNew(db, setNewMessages)];
    return () => stops.forEach((stop) => stop());
  }, [db, hasMessages]);
  const keepDays = forms?.keepDays ?? null;
  useEffect(() => {
    if (!auth.currentUser || keepDays === null) return;
    // Without a connection it happens the next time someone opens the admin.
    timeAtFirebase(auth.currentUser).then((now) => deleteOld(db, keepDays, now)).catch(() => {});
  }, [auth, db, keepDays]);
  const uploads = project?.uploads === true && storage !== null;
  const blaze = project?.plan === 'blaze';
  const me = useMemo(() => ({ uid, isOwner, uploads, blaze }), [uid, isOwner, uploads, blaze]);

  useEffect(() => {
    desk.watch(...pages);
    const save = () => void desk.save();
    const saveWhenHidden = () => {
      if (document.visibilityState === 'hidden') save();
    };
    const warn = (event: BeforeUnloadEvent) => {
      if (!desk.hasUnsaved) return;
      save();
      event.preventDefault();
    };
    addEventListener('online', save);
    addEventListener('beforeunload', warn);
    document.addEventListener('visibilitychange', saveWhenHidden);
    return () => {
      desk.stop();
      removeEventListener('online', save);
      removeEventListener('beforeunload', warn);
      document.removeEventListener('visibilitychange', saveWhenHidden);
    };
  }, [desk]);
  useEffect(() => desk.watch(list, open), [desk, list, open]);

  const logOut = async () => {
    await desk.save();
    if (desk.hasUnsaved && !confirm(t.menu.logOutUnsaved)) return;
    await signOut(auth);
    location.hash = to.pages;
  };

  useEffect(() => {
    if (route.screen !== 'pages' && route.screen !== 'list') setNews(undefined);
    if (!('at' in route)) scrollTo(0, 0);
  }, [hash]);
  const tell = (page: Page, what: NewsOf) => {
    setNews({ page, ...what });
    location.hash = to.overview(page);
  };
  const mediaLink = (
    <a href={to.media} className="list" aria-current={route.screen === 'media' ? 'page' : undefined}>
      <Image className="ic" aria-hidden />
      {t.media.title}
    </a>
  );
  const messagesLink = hasMessages && <MessagesLink count={newMessages} current={route.screen === 'messages'} />;
  const listLinks = (
    <>
      {lists.map(({ type }) => (
        <a key={type} className="list" href={to.list(type)} aria-current={list?.type === type ? 'page' : undefined}>
          {config.types[type]?.order !== undefined && typeof config.types[type].order === 'object' ? (
            <Newspaper className="ic" aria-hidden />
          ) : (
            <LayoutList className="ic" aria-hidden />
          )}
          {config.types[type]?.label}
        </a>
      ))}
      {mediaLink}
    </>
  );

  /** Apart from the content. The security rules decide who can really do this. */
  const manageLinks = (
    <>
      {isOwner && (
        <>
          <a href={to.people} aria-current={route.screen === 'people' ? 'page' : undefined}>
            <Users className="ic" aria-hidden />
            {t.people.title}
            <Waiting count={waiting.length} />
          </a>
          <a href={to.settings} aria-current={route.screen === 'settings' ? 'page' : route.screen === 'email' ? 'true' : undefined}>
            <Cog className="ic" aria-hidden />
            {t.settings.title}
          </a>
        </>
      )}
      <a href={to.accessibility} aria-current={route.screen === 'accessibility' ? 'page' : undefined}>
        <Person className="ic" aria-hidden />
        {t.tips.title}
        <TipCount />
      </a>
      <a href={to.help} aria-current={route.screen === 'help' ? 'page' : undefined}>
        <LifeBuoy className="ic" aria-hidden />
        {t.help.title}
      </a>
    </>
  );

  const chooseLanguage = (
    // Without a connection it still changes here, and Firebase saves it later.
    <ChooseLanguage onChoose={(language) => void saveLanguage(db, uid, language).catch(() => {})} />
  );
  // An address with a language that the website doesn't have opens the page itself.
  const language = 'language' in route && languagesOf(config).slice(1).find((one) => one === route.language);
  let screen: ReactNode;
  if (open && route.screen === 'translate' && language) {
    screen = <Translate key={`${open.id} ${language}`} page={open} language={language} at={'at' in route ? route.at : undefined} />;
  } else if (open && (route.screen === 'edit' || route.screen === 'translate')) {
    screen = <Edit key={open.id} page={open} at={'at' in route ? route.at : undefined} onDone={(what) => tell(open, { what })} />;
  } else if (open && route.screen === 'check') {
    screen = <Check key={open.id} page={open} onPublished={(version) => tell(open, { what: 'published', version })} />;
  } else if (open && route.screen === 'history') {
    screen = <History key={open.id} page={open} />;
  } else if (list && route.screen === 'list') {
    screen = <ListScreen key={list.type} list={list} news={news?.page.type === list.type ? news : undefined} onNews={setNews} />;
  } else if (route.screen === 'media') {
    screen = <Media />;
  } else if (route.screen === 'accessibility') {
    screen = <Accessibility />;
  } else if (route.screen === 'help') {
    screen = <Help hasMessages={hasMessages} />;
  } else if (route.screen === 'settings') {
    screen = <Settings project={project} forms={forms} />;
  } else if (route.screen === 'email' && config.plugins?.email) {
    screen = <EmailScreen key={route.name} name={route.name} />;
  } else if (route.screen === 'messages') {
    screen = <Messages settings={forms} />;
  } else if (route.screen === 'people') {
    screen = <People uid={uid} waiting={waiting} />;
  } else if (route.screen === 'menu') {
    screen = (
      <>
        <div className="head">
          <Title>{t.menu.title}</Title>
        </div>
        <nav className="menu" aria-label={t.menu.content}>
          {listLinks}
          {messagesLink}
        </nav>
        <nav className="menu manage" aria-label={t.menu.manage}>
          {manageLinks}
        </nav>
        {chooseLanguage}
        <Action className="out" icon={LogOut} onPress={() => void logOut()}>
          {t.menu.logOut}
        </Action>
      </>
    );
  } else {
    screen = <Pages pages={pages} published={news?.what === 'published' && isFixed(news.page) ? news : undefined} />;
  }

  // These fill the whole window, like the website does.
  if (open && route.screen === 'preview') return <Preview key={open.id} page={open} desk={desk} {...(language && { language })} />;
  if (open && route.screen === 'version') return <OldVersion key={route.version} page={open} desk={desk} id={route.version} />;

  return (
    <ReportProvider value={report}>
      <div className={`admin is-${route.screen === 'translate' ? 'edit' : route.screen}`}>
        <a className="skip" href="#main" onClick={skip}>
          {t.skip}
        </a>
        <header className="top">
          <a href={to.pages} className="home">
            <Brand />
          </a>
          <ViewWebsite />
          <nav className="side" aria-label={t.menu.content}>
            <a href={to.pages} aria-current={route.screen === 'pages' ? 'page' : undefined}>
              <FileText className="ic" aria-hidden />
              {t.menu.pages}
            </a>
            <ul>
              {pages.map((page) => (
                <li key={page.id}>
                  <PageLink page={page} current={page === open} />
                </li>
              ))}
            </ul>
            {listLinks}
            {messagesLink}
          </nav>
          <div className="side low">
            <nav aria-label={t.menu.manage}>{manageLinks}</nav>
            {chooseLanguage}
            <Action className="out" icon={LogOut} onPress={() => void logOut()}>
              {t.menu.logOut}
            </Action>
          </div>
          <nav className="tabs" aria-label={t.menu.main}>
            <a href={to.pages} aria-current={route.screen === 'pages' ? 'page' : open && !list ? 'true' : undefined}>
              <FileText className="ic" aria-hidden />
              {t.menu.pages}
            </a>
            <a href={to.media} aria-current={route.screen === 'media' ? 'page' : undefined}>
              <Image className="ic" aria-hidden />
              {t.media.title}
            </a>
            {messagesLink}
            <a href={to.menu} aria-current={route.screen === 'menu' ? 'page' : list || IN_MENU.includes(route.screen) ? 'true' : undefined}>
              <Menu className="ic" aria-hidden />
              {t.menu.title}
              <Waiting count={waiting.length} />
            </a>
          </nav>
        </header>
        <main id="main" tabIndex={-1}>
          <MeProvider value={me}>
            <DeskProvider value={desk}>
              {pages.length + lists.length > 0 ? screen : <p className="loading">{t.menu.noPages}</p>}
            </DeskProvider>
          </MeProvider>
        </main>
      </div>
    </ReportProvider>
  );
}

/** The part of the address after # is already used for the screens. */
const skip = (event: MouseEvent) => {
  event.preventDefault();
  document.getElementById('main')?.focus();
};

function PageLink({ page, current }: { page: Page; current: boolean }) {
  const { config, t } = useSetup();
  const { loaded, live, toPublish } = usePage(page);
  return (
    <a href={to.edit(page)} aria-current={current ? 'page' : undefined}>
      {config.types[page.type]?.label}
      {loaded && live && toPublish > 0 && (
        <span className="dot">
          <span className="hide">, {t.pages.notPublished}</span>
        </span>
      )}
    </a>
  );
}

function ViewWebsite() {
  const { website, t } = useSetup();
  return (
    <Go href={website} kind="web" icon={ExternalLink} outside>
      {t.menu.viewWebsite}
    </Go>
  );
}
