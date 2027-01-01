/** One list, such as news or products: what is in it, in which order, and what is in the bin. */
import { ArrowDown, ArrowUp, CircleAlert, CircleCheck, CircleDot, Plus, Send, Trash2, Undo2 } from 'lucide-react';
import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import { Button } from 'react-aria-components';
import { changesOf, inWords, valuesOf } from './content.ts';
import type { ItemList, Row } from './desk.ts';
import type { Page } from './editing.ts';
import { Published, Status } from './Pages.tsx';
import { to } from './route.ts';
import { useMe, useSetup } from './setup.ts';
import { deleteForGood, finishDeleting } from './store.ts';
import { dayOf } from './texts.ts';
import { ToTranslate } from './Translate.tsx';
import { ForMembers } from './Visitors.tsx';
import { Action, Ask, Go, Loading, Title, useName } from './ui.tsx';

/** What just happened to an item, until the editor goes somewhere else. */
export type News = { page: Page } & ({ what: 'published'; version: string } | { what: 'off' | 'deleted' | 'back' });

export function ListScreen({ list, news, onNews }: { list: ItemList; news: News | undefined; onNews: (news: News) => void }) {
  const { config, db, t } = useSetup();
  const { isOwner, uid } = useMe();
  const [purging, setPurging] = useState<Row>();
  const { loaded, rows, bin, orderChanged } = useSyncExternalStore(list.subscribe, list.getState);
  const type = config.types[list.type];
  const place = useRef<HTMLUListElement>(null);
  const [said, say] = useState('');
  const [failed, setFailed] = useState(false);
  const nameOf = (row: Row) => row.title.trim() || t.lists.untitled(type?.itemLabel);

  const move = (row: Row, from: number, step: -1 | 1) => {
    list.move(row.id, step);
    const now = from + step;
    say(t.lists.moved(nameOf(row), now + 1, rows.length));
    // At the end of the list this button can't be used any more.
    const next = now === 0 ? 'down' : now === rows.length - 1 ? 'up' : step === 1 ? 'down' : 'up';
    setTimeout(() => place.current?.querySelector<HTMLElement>(`[data-item="${row.id}"] [data-move="${next}"]`)?.focus(), 0);
  };
  const [purged, setPurged] = useState<{ text: string; failed: boolean }>();
  // Nobody has to wait for this, and the next time is fine too.
  useEffect(() => void (isOwner && finishDeleting(db).catch(() => {})), [db, isOwner]);
  const purgedText = useRef<HTMLParagraphElement>(null);
  const purge = async (row: Row) => {
    setPurging(undefined);
    await deleteForGood(db, row.id, uid).then(
      () => setPurged({ text: t.lists.purged(nameOf(row)), failed: false }),
      () => setPurged({ text: t.lists.failed, failed: true }),
    );
    setTimeout(() => purgedText.current?.focus(), 0);
  };
  const publishOrder = async () => {
    setFailed(false);
    await list.publishOrder().catch(() => setFailed(true));
  };

  return (
    <>
      <div className="head">
        <Title>{type?.label ?? list.type}</Title>
        <Go href={to.edit({ id: useNewId(rows), type: list.type })} kind="go" icon={Plus}>
          {t.lists.add(type?.itemLabel)}
        </Go>
      </div>
      {news && <Told key={news.what} news={news} onNews={onNews} />}
      {(orderChanged || failed) && (
        <section className="msg">
          {failed ? <CircleAlert className="ic" aria-hidden /> : <CircleDot className="ic" aria-hidden />}
          <h2>
            <span role="status">{failed ? t.lists.orderFailed : t.lists.newOrder}</span>
          </h2>
          <Action
            kind="text"
            icon={Undo2}
            onPress={() => {
              setFailed(false);
              list.undoOrder();
            }}
          >
            {t.lists.undoOrder}
          </Action>
          <Action kind="go" icon={Send} onPress={() => void publishOrder()}>
            {t.lists.publishOrder}
          </Action>
        </section>
      )}
      {!loaded && <Loading />}
      {loaded && rows.length === 0 && <p className="soft">{t.lists.empty}</p>}
      {loaded && rows.length > 0 && (
        <div className="sheet">
          {!list.byHand && (
            <div className="cols" aria-hidden="true">
              <span>{type?.titleLabel ?? t.edit.title}</span>
              <span>{t.pages.status}</span>
              <span>{t.pages.lastPublished}</span>
            </div>
          )}
          <ul ref={place} className={`pages ${list.byHand ? 'hand' : ''}`} aria-label={type?.label ?? list.type}>
            {rows.map((row, i) => (
              <li key={row.id} data-item={row.id}>
                {list.byHand && (
                  <div className="ord">
                    <Button className="i" data-move="up" isDisabled={i === 0} aria-label={t.lists.up(nameOf(row))} onPress={() => move(row, i, -1)}>
                      <ArrowUp className="ic" aria-hidden />
                    </Button>
                    <Button className="i" data-move="down" isDisabled={i === rows.length - 1} aria-label={t.lists.down(nameOf(row))} onPress={() => move(row, i, 1)}>
                      <ArrowDown className="ic" aria-hidden />
                    </Button>
                  </div>
                )}
                <Item list={list} row={row} name={nameOf(row)} />
              </li>
            ))}
          </ul>
        </div>
      )}
      {bin.length > 0 && (
        <details className="binned">
          <summary>
            <Trash2 className="ic" aria-hidden />
            {t.lists.bin(bin.length)}
          </summary>
          <ul className="sheet">
            {bin.map((row) => (
              <li key={row.id}>
                {nameOf(row)}
                <Go kind="text" icon={Undo2} about={nameOf(row)} href={to.edit({ id: row.id, type: list.type })}>
                  {t.preview.view}
                </Go>
                {isOwner && (
                  <Button className="i" aria-label={t.lists.purgeWhich(nameOf(row))} onPress={() => setPurging(row)}>
                    <Trash2 className="ic" aria-hidden />
                  </Button>
                )}
              </li>
            ))}
          </ul>
        </details>
      )}
      {/* In sight, because the item itself is gone from the screen. */}
      <p className={purged?.failed ? 'told err' : 'told'} role="status" ref={purgedText} tabIndex={-1}>
        {purged?.text}
      </p>
      <p className="hide" role="status">
        {said}
      </p>
      <Ask
        title={purging ? t.lists.purgeAsk(nameOf(purging)) : ''}
        yes={t.lists.purge}
        isOpen={purging !== undefined}
        onYes={() => purging && void purge(purging)}
        onClose={() => setPurging(undefined)}
      >
        {t.lists.purgeWhat}
      </Ask>
    </>
  );
}

/** A new item gets its id here, and is stored once there is something in it. */
function useNewId(rows: Row[]): string {
  const [id, setId] = useState(() => crypto.randomUUID() as string);
  const isUsed = rows.some((row) => row.id === id);
  useEffect(() => {
    if (isUsed) setId(crypto.randomUUID());
  }, [isUsed]);
  return id;
}

function Item({ list, row, name }: { list: ItemList; row: Row; name: string }) {
  const { config, t } = useSetup();
  const type = config.types[list.type];
  const place = { id: row.id, type: list.type };
  const { languages, toPublish } = changesOf(config, place, row.draft, row.live);
  // What the list is sorted by, or else the first short fact, such as a price.
  const sortedBy = typeof type?.order === 'object' ? type.order.field : undefined;
  const fact = sortedBy ?? Object.keys(type?.fields ?? {}).find((key) => ['date', 'dateTime', 'price', 'number'].includes(type?.fields[key]?.kind ?? ''));
  const field = fact === undefined ? undefined : type?.fields[fact];
  const about = field && fact ? inWords(t, field, valuesOf(config, list.type, row.draft)[`fields.${fact}`]) : '';
  return (
    <>
      <a className="row" href={to.edit(place)}>
        <div>
          <h2>{name}</h2>
          {about && <p>{about}</p>}
        </div>
        <Status live={row.live} toPublish={toPublish}><ForMembers audience={row.draft.audience} /><ToTranslate languages={languages} /></Status>
        {row.live && (
          <span className="when">
            <span className="hide">{t.pages.lastPublished}: </span>
            {dayOf(t, (row.live.publishedAt as { toDate(): Date }).toDate())}
          </span>
        )}
      </a>
      {(row.live === null || toPublish > 0) && (
        <Go href={to.check(place)} icon={Send} about={name}>
          {t.check.checkAndPublish}
        </Go>
      )}
    </>
  );
}

/** At the top of the list, and read out. */
function Told({ news, onNews }: { news: News; onNews: (news: News) => void }): ReactNode {
  const { t } = useSetup();
  const { page } = news;
  const name = useName(page);
  const message = useRef<HTMLHeadingElement>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => message.current?.focus(), []);
  if (news.what === 'published') return <Published page={page} version={news.version} />;
  const says = { off: t.lists.isOff, deleted: t.lists.isDeleted, back: t.lists.isBack }[news.what](name);
  return (
    <section className="msg">
      <CircleCheck className="ic" aria-hidden />
      <h2 ref={message} tabIndex={-1}>
        {failed ? t.lists.failed : says}
      </h2>
      {news.what === 'deleted' && (
        <Action icon={Undo2} onPress={() => void page.setInBin(false).then(() => onNews({ page, what: 'back' }), () => setFailed(true))}>
          {t.lists.putBack}
        </Action>
      )}
    </section>
  );
}
