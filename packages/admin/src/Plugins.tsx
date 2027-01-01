/** The plug-ins in Settings. The developer installs them, and an owner sees here whether they work. */
import { REBUILD_HOSTS } from '@lampion-cms/core';
import { CircleCheck, RefreshCw, TriangleAlert } from 'lucide-react';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { askRebuild, lastSign, watchHealth, type Health } from './plugins.ts';
import { useSetup } from './setup.ts';
import { momentOf } from './texts.ts';
import { Action } from './ui.tsx';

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

/** Only for a website that doesn't refresh by itself. */
export function Rebuild() {
  const { config, db, t } = useSetup();
  const { plugins: p, settings } = t;
  const [health, setHealth] = useState<Health | null>();
  useEffect(() => watchHealth(db, 'rebuild', setHealth), [db]);
  const { state, start } = useAsk(health, () => askRebuild(db));
  const host = config.plugins?.rebuild?.host;
  if (host === undefined) return null;
  return (
    <section>
      <h2>{p.rebuild}</h2>
      <p>{p.rebuildWhat(REBUILD_HOSTS[host])}</p>
      <div role="status">
        {health === undefined ? (
          // Keeps its place, so that nothing moves under someone's finger.
          <p className="works">{'\u00a0'}</p>
        ) : state === 'silent' || (health === null && state !== 'waiting') ? (
          <State good={false}>{health === null && state !== 'silent' ? p.notTested : p.silent}</State>
        ) : state === 'waiting' ? (
          <p className="soft">{p.waiting}</p>
        ) : health?.problem ? (
          <State good={false}>{p.problem[health.problem](REBUILD_HOSTS[host])}</State>
        ) : (
          <State good>{p.rebuilt(momentOf(t, health?.workedAt))}</State>
        )}
      </div>
      <Action icon={RefreshCw} isPending={state === 'waiting' || health === undefined} onPress={start}>
        {p.rebuildNow}
      </Action>
      <p className="err" role="alert">
        {state === 'failed' ? settings.failed : ''}
      </p>
    </section>
  );
}
