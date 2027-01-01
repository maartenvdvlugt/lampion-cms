/** What visitors sent. Everything in a message is shown as text, because a stranger typed it. */
import { phoneLink } from '@lampion-cms/core';
import { Inbox, ListChecks, Mail, Trash2 } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Checkbox } from 'react-aria-components';
import { inWords } from './content.ts';
import { deleteMessages, formLabel, languageOf, markRead, MANY, replyLink, watchMessages, type FormSettings, type Received } from './messages-data.ts';
import { to } from './route.ts';
import { useMe, useSetup } from './setup.ts';
import { languageName, momentOf } from './texts.ts';
import { Action, Ask, Explain, Go, Loading, Title } from './ui.tsx';

/** In the menu. */
export function MessagesLink({ count, current }: { count: number; current: boolean }) {
  const { t } = useSetup();
  return (
    <a href={to.messages} className="inbox" aria-current={current ? 'page' : undefined}>
      <Inbox className="ic" aria-hidden />
      {t.messages.title}
      {count > 0 && (
        <span className="num">
          <span aria-hidden="true">{count > MANY ? `${MANY}+` : count}</span>
          <span className="hide">, {t.messages.new(count)}</span>
        </span>
      )}
    </a>
  );
}

const STEP = 50;

export function Messages({ settings }: { settings: FormSettings | undefined }) {
  const { config, db, t } = useSetup();
  const { isOwner } = useMe();
  const [count, setCount] = useState(STEP);
  const [found, setFound] = useState<{ messages: Received[]; hasMore: boolean }>();
  /** The ticked ones, or nothing when someone just reads. */
  const [chosen, setChosen] = useState<string[]>();
  const [asking, setAsking] = useState<string[]>();
  const [told, setTold] = useState<{ text: string; failed: boolean }>();
  const message = useRef<HTMLParagraphElement>(null);
  useEffect(() => watchMessages(db, config, count, (messages, hasMore) => setFound({ messages, hasMore })), [db, config, count]);

  const messages = found?.messages ?? [];
  // Someone else may have deleted one of them.
  const ticked = messages.filter(({ id }) => chosen?.includes(id)).map(({ id }) => id);
  const remove = (ids: string[]) => {
    setAsking(undefined);
    deleteMessages(db, ids).then(
      () => {
        setTold({ text: t.messages.deleted(ids.length), failed: false });
        setChosen(undefined);
      },
      () => setTold({ text: t.messages.failed, failed: true }),
    ).finally(() => message.current?.focus());
  };
  const nameOf = (one: Received) => one.from || t.messages.nobody;
  const settingsLink = isOwner && (
    <Go kind="text" href={to.settings}>
      {t.settings.title}
    </Go>
  );
  return (
    <>
      <div className="head">
        <Title>{t.messages.title}</Title>
        {messages.length > 1 && !chosen && (
          <Action icon={ListChecks} onPress={() => setChosen([])}>
            {t.messages.select}
          </Action>
        )}
      </div>
      {settings && !settings.open && (
        <p className="msg">
          {isOwner ? t.messages.off : t.messages.offAskOwner} {settingsLink}
        </p>
      )}
      <p ref={message} tabIndex={-1} role="status" className={told?.failed ? 'told err' : 'told'}>
        {told?.text}
      </p>
      {chosen && (
        <div className="acts picks">
          <Checkbox
            className="open"
            isSelected={ticked.length === messages.length}
            isIndeterminate={ticked.length > 0 && ticked.length < messages.length}
            onChange={(all) => setChosen(all ? messages.map(({ id }) => id) : [])}
          >
            <span className="box" aria-hidden="true" />
            {t.messages.all}
          </Checkbox>
          <Action kind="go" icon={Trash2} isDisabled={ticked.length === 0} onPress={() => setAsking(ticked)}>
            {t.messages.deleteChosen(ticked.length)}
          </Action>
          <Action onPress={() => setChosen(undefined)}>{t.cancel}</Action>
        </div>
      )}
      {!found ? (
        <Loading />
      ) : messages.length === 0 ? (
        <p className="soft">{t.messages.empty}</p>
      ) : chosen ? (
        <ul className="sheet">
          {messages.map((one) => (
            <li key={one.id} className="mail">
              <Checkbox
                className="open"
                isSelected={chosen.includes(one.id)}
                onChange={(on) => setChosen(on ? [...chosen, one.id] : chosen.filter((id) => id !== one.id))}
              >
                <span className="box" aria-hidden="true" />
                <Summary one={one} name={nameOf(one)} />
              </Checkbox>
            </li>
          ))}
        </ul>
      ) : (
        <ul className="sheet">
          {messages.map((one) => (
            <li key={one.id} className="mail">
              <details
                onToggle={(event) => {
                  // Without a connection Firebase saves it later.
                  if (event.currentTarget.open && !one.read) void markRead(db, one.id).catch(() => {});
                }}
              >
                <summary>
                  <Summary one={one} name={nameOf(one)} />
                </summary>
                <Opened one={one} name={nameOf(one)} onDelete={() => setAsking([one.id])} />
              </details>
            </li>
          ))}
        </ul>
      )}
      {found?.hasMore && <Action className="older" onPress={() => setCount(count + STEP)}>{t.messages.older}</Action>}
      {settings && settings.keepDays !== null && messages.length > 0 && (
        <p className="lab soft">
          {t.messages.kept(settings.keepDays)}
          <Explain about={t.settings.keep}>{t.settings.keepWhy}</Explain>
        </p>
      )}
      <Ask
        title={t.messages.deleteAsk(asking?.length ?? 1)}
        yes={t.lists.purge}
        isOpen={asking !== undefined}
        onYes={() => asking && remove(asking)}
        onClose={() => setAsking(undefined)}
      >
        {t.messages.deleteWhat}
      </Ask>
    </>
  );
}

function Summary({ one, name }: { one: Received; name: string }) {
  const { config, t } = useSetup();
  const label = Object.keys(config.forms ?? {}).length > 1 ? formLabel(config, one) : undefined;
  return (
    <>
      {!one.read && (
        <span className="dot">
          <span className="hide">{t.messages.isNew} </span>
        </span>
      )}
      <b dir="auto">{name}</b>
      {label && <span className="soft">{label}</span>}
      <span className="soft time">{momentOf(t, one.createdAt)}</span>
    </>
  );
}

function Opened({ one, name, onDelete }: { one: Received; name: string; onDelete: () => void }) {
  const { config, t } = useSetup();
  const language = languageOf(config, one);
  return (
    <div>
      <dl>
        {one.parts.map(({ name: key, label, field, value }) => (
          <div key={key}>
            <dt>{label}</dt>
            <dd dir="auto">{field.kind === 'phone' ? <a href={phoneLink(String(value))}>{String(value)}</a> : inWords(t, field, value)}</dd>
          </div>
        ))}
        {language && (
          <div>
            <dt>{t.messages.language}</dt>
            <dd>{languageName(t, language)}</dd>
          </div>
        )}
      </dl>
      <div className="acts">
        {one.email !== null && (
          <a className="btn" href={replyLink(one.email, config.site.name)}>
            <Mail className="ic" aria-hidden />
            {t.messages.reply}
            <span className="hide"> {t.messages.to(name)}</span>
          </a>
        )}
        <Action icon={Trash2} about={t.messages.from(name)} onPress={onDelete}>
          {t.lists.delete}
        </Action>
      </div>
    </div>
  );
}
