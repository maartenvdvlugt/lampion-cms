/** A new version of Lampion: a message for owners, and the version in Settings. */
import { CircleArrowUp, CircleCheck, Mail, ShieldAlert } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useMe, useSetup } from './setup.ts';
import { Action, Go } from './ui.tsx';
import { isPutAway, lookForUpdates, newsFor, putAway, VERSION, type Updates } from './updates-data.ts';

const HOW = 'https://docs.lampion.dev/updating';

let asked: Promise<Updates | null> | undefined;
/** Undefined while it is looking, and null when it can't find out. */
function useUpdates(): Updates | null | undefined {
  const { updates: isOn } = useSetup();
  const { isOwner } = useMe();
  const [updates, setUpdates] = useState<Updates | null>();
  useEffect(() => {
    if (isOn && isOwner) void (asked ??= lookForUpdates(localStorage, Date.now())).then(setUpdates);
  }, [isOn, isOwner]);
  return updates;
}

/** Above the pages. An editor can't do anything with it, so only owners see it. */
export function UpdateMessage() {
  const { config, help, t: { updates: t } } = useSetup();
  const updates = useUpdates();
  const [away, setAway] = useState(false);
  const news = updates ? newsFor(VERSION, updates) : 'none';
  if (!updates || news === 'none' || (news === 'new' && (away || isPutAway(localStorage, updates)))) return null;
  const Icon = news === 'security' ? ShieldAlert : CircleArrowUp;
  const subject = encodeURIComponent(t.subject[news](config.site.name));
  const body = encodeURIComponent(t.body(VERSION, updates.latest, HOW));
  return (
    <section className={`msg update ${news}`}>
      <Icon className="ic" aria-hidden />
      <div>
        <h2>{t.news[news]}</h2>
        <p className="soft">{help ? t.ask(help.name) : t.askMaker}</p>
      </div>
      {help?.email && (
        <Go href={`mailto:${encodeURIComponent(help.email)}?subject=${subject}&body=${body}`} icon={Mail} kind={news === 'security' ? 'go' : 'plain'}>
          {t.mail(help.name)}
        </Go>
      )}
      {!help?.email && (
        <Go href={HOW} outside>
          {t.how}
        </Go>
      )}
      {news === 'new' && (
        <Action
          kind="text"
          onPress={() => {
            putAway(localStorage, updates);
            setAway(true);
          }}
        >
          {t.later}
        </Action>
      )}
    </section>
  );
}

/** In Settings. */
export function Version() {
  const { updates: isOn, t: { updates: t } } = useSetup();
  const updates = useUpdates();
  const news = updates && newsFor(VERSION, updates);
  return (
    <section>
      <h2>{t.title}</h2>
      <p className="works">
        {news === 'none' && <CircleCheck className="ic good" aria-hidden />}
        {news === 'security' && <ShieldAlert className="ic warn" aria-hidden />}
        {news === 'new' && <CircleArrowUp className="ic" aria-hidden />}
        <span>
          {t.version(VERSION)}
          {news && ` ${t.state[news]}`}
        </span>
      </p>
      <Go href={HOW} kind="text" outside>
        {t.how}
      </Go>
      {!isOn && <p className="soft">{t.off}</p>}
    </section>
  );
}
