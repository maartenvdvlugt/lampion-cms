import { CircleAlert, CircleCheck, CircleDot, ExternalLink, EyeOff, History, Send } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import type { Page, PageState } from './editing.ts';
import { to } from './route.ts';
import { useSetup } from './setup.ts';
import { dayOf } from './texts.ts';
import { Action, Go, Title, usePage } from './ui.tsx';

export function Pages({ pages, published }: { pages: Page[]; published: { page: Page; version: string } | undefined }) {
  const { t } = useSetup();
  return (
    <>
      <div className="head">
        <Title>{t.menu.pages}</Title>
      </div>
      {published && <Published key={published.version} {...published} />}
      <div className="sheet">
        <div className="cols" aria-hidden="true">
          <span>{t.pages.page}</span>
          <span>{t.pages.status}</span>
          <span>{t.pages.lastPublished}</span>
        </div>
        <ul className="pages" aria-label={t.pages.list}>
          {pages.map((page) => (
            <Row key={page.name} page={page} />
          ))}
        </ul>
      </div>
    </>
  );
}

function Row({ page }: { page: Page }) {
  const { config, t } = useSetup();
  const state = usePage(page);
  const type = config.types[page.name];
  return (
    <li>
      <a className="row" href={to.edit(page.name)}>
        <div>
          <h2>{type?.label}</h2>
          {type?.about && <p>{type.about}</p>}
        </div>
        {state.loaded ? <Status {...state} /> : <span className="stat">{t.loading}</span>}
        {state.publishedAt && (
          <span className="when">
            <span className="hide">{t.pages.lastPublished}: </span>
            {dayOf(t, state.publishedAt)}
          </span>
        )}
      </a>
      {state.loaded && state.changes.length > 0 && (
        <Go href={to.check(page.name)} icon={Send} about={type?.label ?? ''}>
          {t.check.checkAndPublish}
        </Go>
      )}
    </li>
  );
}

export function Status({ live, changes }: Pick<PageState, 'live' | 'changes'>) {
  const { t } = useSetup();
  const [Icon, text] = !live
    ? [EyeOff, t.status.off]
    : changes.length > 0
      ? [CircleDot, t.status.changes(changes.length)]
      : [CircleCheck, t.status.on];
  return (
    <span className={`stat ${live && changes.length === 0 ? '' : 'new'}`}>
      <Icon className="ic" aria-hidden />
      {text}
    </span>
  );
}

function Published({ page, version }: { page: Page; version: string }) {
  const { config, website, t } = useSetup();
  const type = config.types[page.name];
  const label = type?.label ?? page.name;
  const state = usePage(page);
  const message = useRef<HTMLHeadingElement>(null);
  const [hasOlder, setHasOlder] = useState(false);
  const [undo, setUndo] = useState<'no' | 'busy' | 'done' | 'failed'>('no');
  // Runs after the heading of the screen took the focus, so this is what gets read out.
  useEffect(() => message.current?.focus(), [undo === 'done' || undo === 'failed']);
  useEffect(() => {
    // The button just doesn't show when this fails.
    page.history(2).then((found) => setHasOlder(found.length > 1), () => {});
  }, [page]);

  const putBack = async () => {
    setUndo('busy');
    await page.undoPublishing(version).then(() => setUndo('done'), () => setUndo('failed'));
  };
  const canUndo = hasOlder && (undo === 'no' || undo === 'busy') && state.version === version && state.changes.length === 0;
  const Icon = undo === 'failed' ? CircleAlert : undo === 'done' ? History : CircleCheck;
  return (
    <section className="msg">
      <Icon className="ic" aria-hidden />
      <h2 ref={message} tabIndex={-1}>
        {undo === 'failed'
          ? t.published.notBack(label)
          : undo === 'done'
            ? t.published.isBack(label)
            : t.published.done(label)}
      </h2>
      {type?.path && undo !== 'failed' && (
        <Go href={new URL(type.path, website).href} icon={ExternalLink} outside>
          {t.published.see}
        </Go>
      )}
      {canUndo && (
        <Action icon={History} isPending={undo === 'busy'} onPress={() => void putBack()}>
          {t.published.putBack}
        </Action>
      )}
      {(undo === 'done' || undo === 'failed') && (
        <Go href={to.history(page.name)} icon={History}>
          {t.history.title}
        </Go>
      )}
    </section>
  );
}
