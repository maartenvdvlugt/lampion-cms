import { CircleAlert, CircleCheck, CircleDot, ExternalLink, EyeOff, History, Send } from 'lucide-react';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import type { Page } from './editing.ts';
import { shownAt } from './previewing.ts';
import { to } from './route.ts';
import { useMe, useSetup } from './setup.ts';
import { dayOf } from './texts.ts';
import { ToTranslate } from './Translate.tsx';
import { ForMembers } from './Visitors.tsx';
import { UpdateMessage } from './Updates.tsx';
import { Action, Go, Title, useName, usePage } from './ui.tsx';

export function Pages({ pages, published }: { pages: Page[]; published: { page: Page; version: string } | undefined }) {
  const { t } = useSetup();
  return (
    <>
      <div className="head">
        <Title>{t.menu.pages}</Title>
      </div>
      <UpdateMessage />
      {published && <Published key={published.version} {...published} />}
      <div className="sheet">
        <div className="cols" aria-hidden="true">
          <span>{t.pages.page}</span>
          <span>{t.pages.status}</span>
          <span>{t.pages.lastPublished}</span>
        </div>
        <ul className="pages" aria-label={t.pages.list}>
          {pages.map((page) => (
            <Row key={page.id} page={page} />
          ))}
        </ul>
      </div>
    </>
  );
}

function Row({ page }: { page: Page }) {
  const { config, t } = useSetup();
  const state = usePage(page);
  const type = config.types[page.type];
  return (
    <li>
      <a className="row" href={to.edit(page)}>
        <div>
          <h2>{type?.label}</h2>
          {type?.about && <p>{type.about}</p>}
        </div>
        {state.loaded ? <Status {...state}><ForMembers audience={state.values.audience} /><ToTranslate languages={state.languages} /></Status> : <span className="stat">{t.loading}</span>}
        {state.publishedAt && (
          <span className="when">
            <span className="hide">{t.pages.lastPublished}: </span>
            {dayOf(t, state.publishedAt)}
          </span>
        )}
      </a>
      {state.loaded && state.toPublish > 0 && (
        <Go href={to.check(page)} icon={Send} about={type?.label ?? ''}>
          {t.check.checkAndPublish}
        </Go>
      )}
    </li>
  );
}

export function Status({ live, toPublish, children }: { live: unknown; toPublish: number; children?: ReactNode }) {
  const { t } = useSetup();
  const [Icon, text] = !live
    ? [EyeOff, t.status.off]
    : toPublish > 0
      ? [CircleDot, t.status.changes(toPublish)]
      : [CircleCheck, t.status.on];
  const status = (
    <span className={`stat ${live && toPublish === 0 ? '' : 'new'}`}>
      <Icon className="ic" aria-hidden />
      {text}
    </span>
  );
  return children ? <span className="stats">{status}{children}</span> : status;
}

/** What just went on the website. At the top of the list that it is in. */
export function Published({ page, version }: { page: Page; version: string }) {
  const { config, website, t } = useSetup();
  const isBuiltAgain = useMe().blaze && config.plugins?.rebuild !== undefined;
  const label = useName(page);
  const state = usePage(page);
  const path = shownAt(config, page.type, state.live?.slug);
  const message = useRef<HTMLHeadingElement>(null);
  const [hasOlder, setHasOlder] = useState(false);
  const [undo, setUndo] = useState<'no' | 'busy' | 'done' | 'failed'>('no');
  // Runs after the heading of the screen took the focus, so this is what gets read out.
  useEffect(() => message.current?.focus(), [undo === 'done' || undo === 'failed']);
  useEffect(() => {
    // The button just doesn't show when this fails.
    page.canUndoPublishing().then(setHasOlder, () => {});
  }, [page, state.version]);

  const putBack = async () => {
    setUndo('busy');
    await page.undoPublishing(version).then(() => setUndo('done'), () => setUndo('failed'));
  };
  const canUndo = hasOlder && (undo === 'no' || undo === 'busy') && state.version === version && state.toPublish === 0;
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
      {isBuiltAgain && undo !== 'failed' && <p>{t.published.soon}</p>}
      {path !== null && undo !== 'failed' && (
        <Go href={new URL(path, website).href} icon={ExternalLink} outside>
          {t.published.see}
        </Go>
      )}
      {canUndo && (
        <Action icon={History} isPending={undo === 'busy'} onPress={() => void putBack()}>
          {t.published.putBack}
        </Action>
      )}
      {(undo === 'done' || undo === 'failed') && (
        <Go href={to.history(page)} icon={History}>
          {t.history.title}
        </Go>
      )}
    </section>
  );
}
