/** Everything that was ever on the website for one page. */
import { COLLECTIONS } from '@lampion-cms/core';
import { doc, getDoc } from 'firebase/firestore';
import { CircleAlert, CircleCheck, Eye, History as HistoryIcon } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Dialog, Heading, Modal, ModalOverlay } from 'react-aria-components';
import { changedParts, labelOf, valuesOf } from './content.ts';
import type { Page } from './editing.ts';
import { to } from './route.ts';
import { useSetup } from './setup.ts';
import type { Entry } from './store.ts';
import { momentOf } from './texts.ts';
import { Action, Go, Loading, Title, usePage, WhenLoaded } from './ui.tsx';

const STEP = 20;

export const History = ({ page }: { page: Page }) => (
  <WhenLoaded page={page}>{() => <List page={page} />}</WhenLoaded>
);

function List({ page }: { page: Page }) {
  const { config, t } = useSetup();
  const state = usePage(page);
  const label = config.types[page.name]?.label ?? page.name;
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
      location.hash = to.check(page.name);
    } catch {
      setProblem(t.history.notBack);
    }
  };
  const differences = (entry: Entry, older: Entry | undefined) => {
    if (!older) return t.history.first;
    const changed = changedParts(page.parts, valuesOf(config, page.name, older.version), valuesOf(config, page.name, entry.version));
    return changed.map((part) => labelOf(t, part)).join(', ') || t.history.same;
  };

  return (
    <>
      <a className="text" href={to.edit(page.name)}>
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
                {config.types[page.name]?.path && (
                  <Go href={to.version(page.name, entry.id)} icon={Eye} about={t.history.viewWhich(when)}>
                    {t.preview.view}
                  </Go>
                )}
                {!isLive && (
                  <Action
                    icon={HistoryIcon}
                    about={t.history.useWhich(when)}
                    onPress={() => (state.changes.length > 0 ? setAsking(entry) : void use(entry))}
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
      <ModalOverlay className="over" isOpen={asking !== undefined} onOpenChange={() => setAsking(undefined)} isDismissable>
        <Modal className="modal">
          <Dialog role="alertdialog">
            <Heading slot="title">{t.history.replace}</Heading>
            <p>{t.history.replaceWhat(state.changes.length)}</p>
            <div className="acts">
              <Action kind="go" onPress={() => asking && void use(asking)}>
                {t.history.replaceYes}
              </Action>
              <Action onPress={() => setAsking(undefined)}>{t.cancel}</Action>
            </div>
          </Dialog>
        </Modal>
      </ModalOverlay>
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
