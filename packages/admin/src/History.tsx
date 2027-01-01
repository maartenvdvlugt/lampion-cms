/** Everything that was ever on the website for one page. */
import { COLLECTIONS } from '@lampion-cms/core';
import { doc, getDoc } from 'firebase/firestore';
import { CircleAlert, CircleCheck, Eye, History as HistoryIcon } from 'lucide-react';
import { useEffect, useState } from 'react';
import { changesOf, labelOf } from './content.ts';
import type { Page } from './editing.ts';
import { to } from './route.ts';
import { useSetup } from './setup.ts';
import type { Entry } from './store.ts';
import { languageName, momentOf } from './texts.ts';
import { Action, Ask, Go, Loading, Title, useName, usePage, WhenLoaded } from './ui.tsx';

const STEP = 20;

export const History = ({ page }: { page: Page }) => (
  <WhenLoaded page={page}>{() => <List page={page} />}</WhenLoaded>
);

function List({ page }: { page: Page }) {
  const { config, t } = useSetup();
  const state = usePage(page);
  const label = useName(page);
  const [shown, setShown] = useState(STEP);
  const [entries, setEntries] = useState<Entry[]>();
  const [asking, setAsking] = useState<Entry>();
  const [problem, setProblem] = useState('');
  const names = useNames(entries ?? []);

  useEffect(() => {
    let current = true;
    // One more than we show: every version is compared with the one before it.
    page.history(shown + 1).then(
      (found) => current && setEntries(found),
      () => current && setProblem(t.history.notLoaded),
    );
    return () => {
      current = false;
    };
  }, [page, shown, state.version]);

  const use = async (entry: Entry) => {
    setAsking(undefined);
    setProblem('');
    try {
      await page.restore(entry.version);
      location.hash = to.check(page);
    } catch {
      setProblem(t.history.notBack);
    }
  };
  const differences = (entry: Entry, older: Entry | undefined) => {
    if (!older) return t.history.first;
    const { changes, languages } = changesOf(config, page, entry.version, older.version);
    return [
      ...changes.map((part) => labelOf(t, part)),
      ...languages.filter((one) => one.changes.length > 0).map(({ language }) => languageName(t, language)),
    ].join(', ') || t.history.same;
  };

  return (
    <>
      <a className="text" href={to.edit(page)}>
        ‹ {label}
      </a>
      <div className="head">
        <Title>{t.history.title}</Title>
      </div>
      <div role="alert">
        {problem && (
          <p className="fix bad err">
            <CircleAlert className="ic" aria-hidden /> {problem}
          </p>
        )}
      </div>
      {!entries && !problem && <Loading />}
      {entries && (
        <ul className="sheet" aria-label={t.history.list(label)}>
          {entries.slice(0, shown).map((entry, i) => {
            const when = momentOf(t, entry.version.publishedAt);
            const who = names[entry.version.publishedBy];
            const isLive = entry.id === state.version;
            return (
              <li className="chg ver" key={entry.id}>
                <div>
                  <h2>{when}</h2>
                  {isLive && (
                    <span className="stat">
                      <CircleCheck className="ic" aria-hidden />
                      {t.status.on}
                    </span>
                  )}
                  <p className="soft">
                    {differences(entry, entries[i + 1])}
                    {who && ` · ${who}`}
                  </p>
                </div>
                {config.types[page.type]?.path && (
                  <Go href={to.version(page, entry.id)} icon={Eye} about={t.history.viewWhich(when)}>
                    {t.preview.view}
                  </Go>
                )}
                {!isLive && (
                  <Action
                    icon={HistoryIcon}
                    about={t.history.useWhich(when)}
                    onPress={() => (state.toPublish > 0 ? setAsking(entry) : void use(entry))}
                  >
                    {t.history.use}
                  </Action>
                )}
              </li>
            );
          })}
        </ul>
      )}
      {entries && entries.length > shown && (
        <div className="acts">
          <Action onPress={() => setShown(shown + STEP)}>{t.history.older}</Action>
        </div>
      )}
      <Ask
        title={t.history.replace}
        yes={t.history.replaceYes}
        isOpen={asking !== undefined}
        onYes={() => asking && void use(asking)}
        onClose={() => setAsking(undefined)}
      >
        {t.history.replaceWhat(state.toPublish)}
      </Ask>
    </>
  );
}

/** Who published what. Only owners can read the names of others, so editors see only "You". */
function useNames(entries: Entry[]): Record<string, string> {
  const { auth, db, t } = useSetup();
  const [names, setNames] = useState<Record<string, string>>({});
  const people = [...new Set(entries.map(({ version }) => version.publishedBy))].sort().join(' ');
  useEffect(() => {
    let current = true;
    const me = auth.currentUser?.uid;
    const others = people.split(' ').filter((uid) => uid !== '' && uid !== me);
    const look = async (uid: string) => {
      const member = await getDoc(doc(db, COLLECTIONS.team, uid)).catch(() => null);
      return [uid, String(member?.data()?.name ?? '')] as const;
    };
    void Promise.all(others.map(look)).then((found) => {
      if (current) setNames({ ...Object.fromEntries(found), ...(me && { [me]: t.history.you }) });
    });
    return () => {
      current = false;
    };
  }, [auth, db, people]);
  return names;
}
