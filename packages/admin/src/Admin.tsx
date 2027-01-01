/** The frame around every screen: side menu on a computer, bottom menu on a phone. */
import { signOut } from 'firebase/auth';
import { ExternalLink, FileText, LifeBuoy, LogOut, Menu } from 'lucide-react';
import { useEffect, useMemo, useState, type MouseEvent, type ReactNode } from 'react';
import { Check } from './Check.tsx';
import { pagesOf } from './content.ts';
import { Edit } from './Edit.tsx';
import { Page } from './editing.ts';
import { History } from './History.tsx';
import { Pages } from './Pages.tsx';
import { OldVersion, Preview } from './Preview.tsx';
import { ChooseLanguage } from './language.tsx';
import { readRoute, to, useHash } from './route.ts';
import { useSetup } from './setup.ts';
import { saveLanguage } from './store.ts';
import { Action, Brand, Go, Title, usePage } from './ui.tsx';

export function Admin({ uid }: { uid: string }) {
  const { auth, config, db, t } = useSetup();
  const pages = useMemo(
    () => pagesOf(config).map((name) => new Page(db, config, name, uid)),
    [config, db, uid],
  );
  const hash = useHash();
  const route = readRoute(hash, pages.map(({ name }) => name));
  const open = 'page' in route ? pages.find(({ name }) => name === route.page) : undefined;
  /** The page that was just published, until the editor goes somewhere else. */
  const [published, setPublished] = useState<{ page: Page; version: string }>();

  useEffect(() => {
    const stops = pages.map((page) => page.watch());
    const save = () => pages.forEach((page) => void page.flush());
    const saveWhenHidden = () => {
      if (document.visibilityState === 'hidden') save();
    };
    const warn = (event: BeforeUnloadEvent) => {
      if (!pages.some((page) => page.hasUnsaved)) return;
      save();
      event.preventDefault();
    };
    addEventListener('online', save);
    addEventListener('beforeunload', warn);
    document.addEventListener('visibilitychange', saveWhenHidden);
    return () => {
      for (const stop of stops) stop();
      removeEventListener('online', save);
      removeEventListener('beforeunload', warn);
      document.removeEventListener('visibilitychange', saveWhenHidden);
    };
  }, [pages]);

  const logOut = async () => {
    await Promise.all(pages.map((page) => page.flush()));
    const unsaved = pages.some((page) => page.hasUnsaved);
    if (unsaved && !confirm(t.menu.logOutUnsaved)) return;
    await signOut(auth);
    location.hash = to.pages;
  };

  useEffect(() => {
    if (route.screen !== 'pages') setPublished(undefined);
    if (!('at' in route)) scrollTo(0, 0);
  }, [hash]);

  const chooseLanguage = (
    // Without a connection it still changes here, and Firebase saves it later.
    <ChooseLanguage onChoose={(language) => void saveLanguage(db, uid, language).catch(() => {})} />
  );
  let screen: ReactNode;
  if (open && route.screen === 'edit') {
    screen = <Edit key={open.name} page={open} at={route.at} />;
  } else if (open && route.screen === 'check') {
    const done = (version: string) => {
      setPublished({ page: open, version });
      location.hash = to.pages;
    };
    screen = <Check key={open.name} page={open} onPublished={done} />;
  } else if (open && route.screen === 'history') {
    screen = <History key={open.name} page={open} />;
  } else if (route.screen === 'menu') {
    screen = (
      <>
        <div className="head">
          <Title>{t.menu.title}</Title>
        </div>
        <Help />
        {chooseLanguage}
        <Action className="out" icon={LogOut} onPress={() => void logOut()}>
          {t.menu.logOut}
        </Action>
      </>
    );
  } else {
    screen = <Pages pages={pages} published={published} />;
  }

  // These fill the whole window, like the website does.
  if (open && route.screen === 'preview') return <Preview key={open.name} page={open} />;
  if (open && route.screen === 'version') return <OldVersion key={route.version} page={open} id={route.version} />;

  return (
    <div className={`admin is-${route.screen}`}>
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
              <li key={page.name}>
                <PageLink page={page} current={page === open} />
              </li>
            ))}
          </ul>
        </nav>
        <div className="side low">
          <Help />
          {chooseLanguage}
          <Action className="out" icon={LogOut} onPress={() => void logOut()}>
            {t.menu.logOut}
          </Action>
        </div>
        <nav className="tabs" aria-label={t.menu.main}>
          <a href={to.pages} aria-current={route.screen === 'pages' ? 'page' : undefined}>
            <FileText className="ic" aria-hidden />
            {t.menu.pages}
          </a>
          <a href={to.menu} aria-current={route.screen === 'menu' ? 'page' : undefined}>
            <Menu className="ic" aria-hidden />
            {t.menu.title}
          </a>
        </nav>
      </header>
      <main id="main" tabIndex={-1}>
        {pages.length > 0 ? screen : <p className="loading">{t.menu.noPages}</p>}
      </main>
    </div>
  );
}

/** The part of the address after # is already used for the screens. */
const skip = (event: MouseEvent) => {
  event.preventDefault();
  document.getElementById('main')?.focus();
};

function PageLink({ page, current }: { page: Page; current: boolean }) {
  const { config, t } = useSetup();
  const { loaded, live, changes } = usePage(page);
  return (
    <a href={to.edit(page.name)} aria-current={current ? 'page' : undefined}>
      {config.types[page.name]?.label}
      {loaded && live && changes.length > 0 && (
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

function Help() {
  const { help, t } = useSetup();
  if (!help) return null;
  return (
    <details className="help">
      <summary>
        <LifeBuoy className="ic" aria-hidden />
        {t.menu.help}
      </summary>
      <p>{t.menu.madeBy(help.name)}</p>
      {help.phone && (
        <p>
          <a href={`tel:${help.phone.replace(/[^+\d]/g, '')}`}>{help.phone}</a>
        </p>
      )}
      {help.email && (
        <p>
          <a href={`mailto:${help.email}`}>{help.email}</a>
        </p>
      )}
    </details>
  );
}
