/** The plug-ins in Settings. The developer installs them, and an owner sees here whether they work. */
import { EMAIL_SERVICES, EMAILS, MAX_RECIPIENTS, REBUILD_HOSTS } from '@lampion-cms/core';
import { CircleCheck, Pencil, RefreshCw, Send, TriangleAlert } from 'lucide-react';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Checkbox, CheckboxGroup, Label } from 'react-aria-components';
import { saveEmailSettings, watchEmailSettings, type EmailSettings } from './emails.ts';
import { askRebuild, askTestEmail, lastSign, watchHealth, type Health } from './plugins-data.ts';
import { to } from './route.ts';
import { useMe, useSetup } from './setup.ts';
import { inTeamOrder, watchTeam, type Member } from './team.ts';
import { momentOf } from './texts.ts';
import { Action, Explain, Go } from './ui.tsx';

/** How long a server function may take. The first one after a quiet time has to start up. */
const PATIENCE = 60_000;

/** Asks a plug-in to do something, and waits until it says how that went. */
function useAsk(health: Health | null | undefined, ask: () => Promise<void>) {
  const [state, setState] = useState<'waiting' | 'answered' | 'silent' | 'failed'>();
  const before = useRef(0);
  const sign = lastSign(health);
  useEffect(() => {
    if (state !== 'waiting' && state !== 'silent') return;
    if (sign > before.current) setState('answered');
  }, [state, sign]);
  useEffect(() => {
    if (state !== 'waiting') return;
    const timer = setTimeout(() => setState('silent'), PATIENCE);
    return () => clearTimeout(timer);
  }, [state]);
  return {
    state,
    start() {
      before.current = sign;
      setState('waiting');
      ask().catch(() => setState('failed'));
    },
  };
}

const State = ({ good, children }: { good: boolean; children: ReactNode }) => (
  <p className="works">
    {good ? <CircleCheck className="ic good" aria-hidden /> : <TriangleAlert className="ic warn" aria-hidden />}
    <span>{children}</span>
  </p>
);

/** How a plug-in is doing, and the button to try it. */
function Try({ health, state, service, good, children }: {
  health: Health | null | undefined;
  state: ReturnType<typeof useAsk>['state'];
  service: string;
  good: (when: string) => string;
  children: ReactNode;
}) {
  const { t } = useSetup();
  const { plugins: p, settings } = t;
  return (
    <>
      <div role="status">
        {health === undefined ? (
          // Keeps its place, so that nothing moves under someone's finger.
          <p className="works">{'\u00a0'}</p>
        ) : state === 'silent' ? (
          <State good={false}>{p.silent}</State>
        ) : state === 'waiting' ? (
          <p className="soft">{p.waiting}</p>
        ) : health === null ? (
          <State good={false}>{p.notTested}</State>
        ) : health.problem ? (
          <State good={false}>{p.problem[health.problem](service)}</State>
        ) : (
          <State good>{good(momentOf(t, health.workedAt))}</State>
        )}
      </div>
      {children}
      <p className="err" role="alert">
        {state === 'failed' ? settings.failed : ''}
      </p>
    </>
  );
}

/** Only for a website that doesn't refresh by itself. */
export function Rebuild() {
  const { config, db, t } = useSetup();
  const { plugins: p } = t;
  const [health, setHealth] = useState<Health | null>();
  useEffect(() => watchHealth(db, 'rebuild', setHealth), [db]);
  const { state, start } = useAsk(health, () => askRebuild(db));
  const host = config.plugins?.rebuild?.host;
  if (host === undefined) return null;
  return (
    <section>
      <h2>{p.rebuild}</h2>
      <p>{p.rebuildWhat(REBUILD_HOSTS[host])}</p>
      <Try health={health} state={state} service={REBUILD_HOSTS[host]} good={p.rebuilt}>
        <Action icon={RefreshCw} isPending={state === 'waiting' || health === undefined} onPress={start}>
          {p.rebuildNow}
        </Action>
      </Try>
    </section>
  );
}

export function Emails() {
  const { config, db, t } = useSetup();
  const { plugins: p } = t;
  const { uid } = useMe();
  const [health, setHealth] = useState<Health | null>();
  useEffect(() => watchHealth(db, 'email', setHealth), [db]);
  const { state, start } = useAsk(health, () => askTestEmail(db, uid));
  const [chosen, setChosen] = useState<EmailSettings>();
  const [failed, setFailed] = useState(false);
  useEffect(() => watchEmailSettings(db, setChosen), [db]);
  const save = (next: Partial<EmailSettings>) => {
    setFailed(false);
    saveEmailSettings(db, next).catch(() => setFailed(true));
  };
  const service = config.plugins?.email?.service;
  if (service === undefined) return null;
  // Nobody should count on emails that never arrived once.
  const hasWorked = Boolean(health?.workedAt);
  return (
    <section>
      <div className="lab">
        <h2>{p.emails}</h2>
        <Explain about={p.emails}>
          {service === 'resend' ? `${p.noEmail} ${p.inAmerica}` : p.noEmail}
        </Explain>
      </div>
      <Try health={health} state={state} service={EMAIL_SERVICES[service]} good={p.emailed}>
        <Action icon={Send} isPending={state === 'waiting' || health === undefined} onPress={start}>
          {p.testEmail}
        </Action>
      </Try>
      {hasWorked && chosen && (
        <>
          <div className="lab under">
            <Checkbox className="open" isSelected={chosen.own} onChange={(own) => save({ own })}>
              <span className="box" aria-hidden="true" />
              {p.own}
            </Checkbox>
            <Explain about={p.own}>{p.ownWhy}</Explain>
          </div>
          <ul className="mails" aria-label={p.own}>
            {EMAILS.map((name) => (
              <li key={name}>
                <Go href={to.email(name)} kind="text" icon={Pencil}>{t.emails.name[name]}</Go>
              </li>
            ))}
          </ul>
          {Object.keys(config.forms ?? {}).length > 0 && <MessagesTo chosen={chosen.messagesTo} onChange={(messagesTo) => save({ messagesTo })} />}
        </>
      )}
      <p className="err" role="alert">
        {failed ? t.settings.failed : ''}
      </p>
    </section>
  );
}

/** Who gets an email for each message from a form. */
function MessagesTo({ chosen, onChange }: { chosen: string[]; onChange: (uids: string[]) => void }) {
  const { db, t } = useSetup();
  const { plugins: p } = t;
  const [team, setTeam] = useState<Member[]>();
  useEffect(() => watchTeam(db, setTeam, () => {}), [db]);
  if (!team) return null;
  // Who left the team stays in the list until someone changes it. The plug-in skips them.
  const here = chosen.filter((uid) => team.some((one) => one.uid === uid));
  return (
      <CheckboxGroup className="under" value={here} onChange={onChange}>
        <div className="lab">
          <Label>{p.messagesTo}</Label>
          <Explain about={p.messagesTo}>{p.messagesToWhy(MAX_RECIPIENTS)}</Explain>
        </div>
        {inTeamOrder(team, t.locale).map(({ uid, name, email }) => (
          <Checkbox key={uid} value={uid} className="open" isDisabled={here.length >= MAX_RECIPIENTS && !here.includes(uid)}>
            <span className="box" aria-hidden="true" />
            {name || email}
          </Checkbox>
        ))}
      </CheckboxGroup>
  );
}
