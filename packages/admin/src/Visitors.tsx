/** Visitors who signed up on the website, below the team. Only owners see this. */
import { Check, CircleCheck, Lock, Search, Trash2, UserX } from 'lucide-react';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Button, Input, Label, TextField } from 'react-aria-components';
import { to } from './route.ts';
import { useSetup } from './setup.ts';
import { Action, Ask, Explain, Go } from './ui.tsx';
import { decide, forget, MAX_WAITING, watchSignUp, watchVisitors, watchWaiting, type SignUp, type Visitor } from './visitors-data.ts';

const nameOf = ({ name, email }: Visitor) => name || email;
const SOME = 50;

/** How many people wait for an owner, in red. */
export function Waiting({ count }: { count: number }) {
  const { t } = useSetup();
  if (count === 0) return null;
  return (
    <span className="num">
      <span aria-hidden="true">{count >= MAX_WAITING ? `${MAX_WAITING - 1}+` : count}</span>
      <span className="hide">, {t.visitors.waitingCount(count)}</span>
    </span>
  );
}

export function Visitors({ waiting: first }: { waiting: readonly Visitor[] }) {
  const { db, t } = useSetup();
  const [others, setOthers] = useState<{ visitors: Visitor[]; hasMore: boolean }>();
  const [signUp, setSignUp] = useState<SignUp>();
  const [count, setCount] = useState(SOME);
  /** The first ones are there already, for the badge. Only who wants to see more of them, asks for more. */
  const [more, setMore] = useState<{ count: number; visitors?: Visitor[] }>({ count: MAX_WAITING });
  const [find, setFind] = useState('');
  const [asking, setAsking] = useState<{ visitor: Visitor; what: 'off' | 'forget' }>();
  const [told, tell] = useState<{ text: string; failed: boolean }>();
  const message = useRef<HTMLParagraphElement>(null);
  useEffect(() => watchSignUp(db, setSignUp), [db]);
  useEffect(
    () => (more.count > MAX_WAITING ? watchWaiting(db, (visitors) => setMore((old) => ({ ...old, visitors })), more.count + 1) : undefined),
    [db, more.count],
  );
  const waiting = (more.visitors ?? first).slice(0, more.count);
  const hasMoreWaiting = more.visitors ? more.visitors.length > more.count : first.length >= MAX_WAITING;
  useEffect(() => watchVisitors(db, find, count, (visitors, hasMore) => setOthers({ visitors, hasMore })), [db, find, count]);

  const act = async (what: Promise<void>, text: string) => {
    setAsking(undefined);
    await what.then(() => tell({ text, failed: false }), () => tell({ text: t.people.failed, failed: true }));
    // The button that was pressed may be gone.
    setTimeout(() => message.current?.focus(), 0);
  };
  const allow = (visitor: Visitor) => void act(decide(db, visitor, true), t.visitors.allowed(nameOf(visitor)));
  const row = (visitor: Visitor, status: ReactNode, tools: ReactNode) => (
    <li key={visitor.uid}>
      <div>
        <h3>{nameOf(visitor)}</h3>
        {visitor.name && <p>{visitor.email}</p>}
      </div>
      {status}
      <span className="tools">{tools}</span>
    </li>
  );
  const request = (visitor: Visitor) =>
    row(
      visitor,
      <span>
        <span className="tag">{t.visitors.status.waiting}</span>
      </span>,
      <>
        <Action icon={Check} about={nameOf(visitor)} onPress={() => allow(visitor)}>
          {t.visitors.approve}
        </Action>
        <Action kind="text" about={nameOf(visitor)} onPress={() => setAsking({ visitor, what: 'off' })}>
          {t.visitors.refuse}
        </Action>
      </>,
    );
  const mayFind = waiting.length >= MAX_WAITING || find !== '' || count > SOME || others?.hasMore;
  const isEmpty = waiting.length === 0 && others?.visitors.length === 0 && !mayFind;

  return (
    <section aria-labelledby="visitors">
      <div className="lab sub">
        <h2 id="visitors">{t.visitors.title}</h2>
        <Explain about={t.visitors.title}>{t.visitors.what}</Explain>
      </div>
      <p ref={message} tabIndex={-1} role="status" className={told?.failed ? 'told err' : 'told'}>
        {told?.text}
      </p>
      {signUp && (isEmpty || signUp === 'closed') && (
        <p className="soft">
          {signUp === 'closed' ? t.visitors.closed : t.visitors.empty}{' '}
          {signUp === 'closed' && (
            <Go kind="text" href={to.settings}>
              {t.settings.title}
            </Go>
          )}
        </p>
      )}
      {find === '' && waiting.length > 0 && (
        <ul className="sheet who" aria-label={t.visitors.waiting}>
          {waiting.map(request)}
        </ul>
      )}
      {find === '' && hasMoreWaiting && (
        <Action about={t.visitors.waiting} onPress={() => setMore((old) => ({ ...old, count: old.count + MAX_WAITING }))}>
          {t.media.more}
        </Action>
      )}
      {mayFind && (
        <TextField className="find" type="search" value={find} onChange={setFind}>
          <Label>
            <Search className="ic" aria-hidden />
            {t.visitors.find}
          </Label>
          <Input className="in" />
        </TextField>
      )}
      {others && others.visitors.length > 0 && (
        <ul className="sheet who" aria-label={t.visitors.list}>
          {others.visitors.map((visitor) =>
            visitor.status === 'waiting' ? request(visitor)
            : visitor.status === 'member'
              ? row(
                  visitor,
                  <span className="stat">
                    <CircleCheck className="ic" aria-hidden />
                    {t.visitors.status.member}
                  </span>,
                  <Action kind="text" icon={UserX} about={nameOf(visitor)} onPress={() => setAsking({ visitor, what: 'off' })}>
                    {t.visitors.switchOff}
                  </Action>,
                )
              : row(
                  visitor,
                  <span className="soft">{t.visitors.status.off}</span>,
                  <>
                    <Action kind="text" about={nameOf(visitor)} onPress={() => allow(visitor)}>
                      {t.visitors.allow}
                    </Action>
                    <Button className="i" aria-label={t.visitors.forgetWho(nameOf(visitor))} onPress={() => setAsking({ visitor, what: 'forget' })}>
                      <Trash2 className="ic" aria-hidden />
                    </Button>
                  </>,
                ),
          )}
        </ul>
      )}
      {find !== '' && others?.visitors.length === 0 && (
        <p className="soft" role="status">
          {t.visitors.notFound}
        </p>
      )}
      {others?.hasMore && <Action onPress={() => setCount(count + SOME)}>{t.media.more}</Action>}
      <Ask
        title={
          !asking ? '' : asking.what === 'forget' ? t.visitors.forgetAsk(nameOf(asking.visitor))
          : asking.visitor.status === 'waiting' ? t.visitors.refuseAsk(nameOf(asking.visitor)) : t.visitors.offAsk(nameOf(asking.visitor))
        }
        yes={asking?.what === 'forget' ? t.visitors.forget : asking?.visitor.status === 'waiting' ? t.visitors.refuse : t.visitors.switchOff}
        isOpen={asking !== undefined}
        onYes={() => {
          if (!asking) return;
          const { visitor, what } = asking;
          void (what === 'forget'
            ? act(forget(db, visitor), t.visitors.forgotten(nameOf(visitor)))
            : act(decide(db, visitor, false), t.visitors.isOff(nameOf(visitor))));
        }}
        onClose={() => setAsking(undefined)}
      >
        {asking?.what === 'forget' ? t.visitors.forgetWhat : t.visitors.offWhat}
      </Ask>
    </section>
  );
}

/** On a page or item that not everyone may see. */
export function ForMembers({ audience }: { audience: unknown }) {
  const { config, t } = useSetup();
  if (!config.visitors || audience === 'public') return null;
  return (
    <span className="todo">
      <Lock className="ic" aria-hidden />
      {t.edit.audiences.members}
    </span>
  );
}
