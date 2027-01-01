'use client';
/** Signing up, logging in, a forgotten password and deleting an account. Your own CSS gives it its look. */
import { safeLink } from '@lampion-cms/core';
import type { AccountTexts, Connection, ProblemCode, SignUp, Visitor, Visitors } from '@lampion-cms/visitors';
import { useRouter } from 'next/navigation';
import { useEffect, useId, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { useVisitor } from './visitor.ts';

export interface AccountFormProps {
  connection: Connection;
  language: string;
  texts: AccountTexts;
}

const MIN_PASSWORD = 10; // The same as in packages/visitors. That one is only loaded later.

/** The page someone came from. Only on this website, so a link can't send them somewhere else. */
function cameFrom(): string | null {
  const to = safeLink(new URLSearchParams(location.search).get('to'));
  return to?.startsWith('/') ? to : null;
}

export function AccountForm({ connection, language, texts: t }: AccountFormProps) {
  const { visitors, visitor } = useVisitor(connection, language, true);
  const router = useRouter();
  const [isDeleted, setDeleted] = useState(false);
  const isMember = visitor?.status === 'member';

  useEffect(() => {
    const to = cameFrom();
    if (isMember && to) router.replace(to);
  }, [isMember, router]);

  let screen: ReactNode;
  if (visitor === undefined) screen = <p role="status">{t.loading}</p>;
  else if (!visitors) screen = <p role="alert">{t.failed}</p>;
  else if (isDeleted && !visitor) screen = <Heading moves>{t.deleted}</Heading>;
  else if (!visitor) screen = <Outside visitors={visitors} t={t} />;
  else if (visitor.status === 'unconfirmed') screen = <Confirm visitors={visitors} visitor={visitor} t={t} />;
  else screen = <Inside visitors={visitors} visitor={visitor} t={t} onDeleted={() => setDeleted(true)} />;
  return <div className="lampion-account">{screen}</div>;
}

/** With `moves` a screen reader starts reading here, because the screen just changed. */
function Heading({ moves = false, children }: { moves?: boolean; children: string }) {
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    if (moves) heading.current?.focus();
  }, [children]);
  return (
    <h1 ref={heading} tabIndex={-1}>
      {children}
    </h1>
  );
}

const codeOf = (error: unknown): ProblemCode => (error as { code?: ProblemCode }).code ?? 'other';

/** One thing at a time, with what went wrong. */
function useAct(t: AccountTexts) {
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');
  const isHere = useRef(true);
  useEffect(() => {
    isHere.current = true;
    return () => {
      isHere.current = false;
    };
  }, []);
  const act = async (what: () => Promise<unknown>) => {
    if (busy) return;
    setBusy(true);
    setProblem('');
    try {
      await what();
    } catch (error) {
      if (isHere.current) setProblem(t[codeOf(error)] ?? t.other);
    }
    if (isHere.current) setBusy(false);
  };
  return { busy, problem, act, clear: () => setProblem('') };
}

interface FieldProps {
  label: string;
  hint?: string;
  name: string;
  type: 'text' | 'email' | 'password';
  autoComplete: string;
  value: string;
  onChange: (value: string) => void;
  minLength?: number;
  maxLength?: number;
}
function Field({ label, hint, onChange, ...input }: FieldProps) {
  const id = useId();
  return (
    <p>
      <label htmlFor={id}>{label}</label>
      <input id={id} required {...input} {...(hint && { 'aria-describedby': `${id}-hint` })} onChange={(event) => onChange(event.target.value)} />
      {hint && <small id={`${id}-hint`}>{hint}</small>}
    </p>
  );
}
const Wrong = ({ children }: { children: string }) => (
  <p role="alert" className="lampion-problem">
    {children}
  </p>
);

type Screen = 'logIn' | 'signUp' | 'forgot' | 'sent';

/** For someone who isn't logged in. */
function Outside({ visitors, t }: { visitors: Visitors; t: AccountTexts }) {
  const [screen, setScreen] = useState<Screen>('logIn');
  const [moved, setMoved] = useState(false);
  const [signUp, setSignUp] = useState<SignUp>('closed');
  const [email, setEmail] = useState('');
  const [name, setName] = useState('');
  const [password, setPassword] = useState('');
  const { busy, problem, act, clear } = useAct(t);
  useEffect(() => {
    // Without an answer there is no button to sign up. Logging in still works.
    visitors.signUpIs().then(setSignUp, () => {});
  }, [visitors]);

  const go = (to: Screen) => {
    setScreen(to);
    setMoved(true);
    setPassword('');
    clear();
  };
  const submit = (event: FormEvent) => {
    event.preventDefault();
    void act(async () => {
      if (screen === 'logIn') return visitors.logIn(email, password);
      if (screen === 'signUp') return visitors.signUp({ email, password, name }, location.href);
      await visitors.forgot(email, location.href);
      go('sent');
    });
  };
  const turn = (to: Screen, words: string) => (
    <p>
      <button type="button" className="lampion-turn" onClick={() => go(to)}>
        {words}
      </button>
    </p>
  );

  if (screen === 'sent') {
    return (
      <>
        <Heading moves>{t.sent}</Heading>
        <p>{t.sentTo.replace('{email}', email.trim())}</p>
        {turn('logIn', t.back)}
      </>
    );
  }
  return (
    <>
      <Heading moves={moved}>{{ logIn: t.logIn, signUp: t.signUp, forgot: t.chooseNew }[screen]}</Heading>
      {screen === 'signUp' && signUp === 'approval' && <p>{t.needsApproval}</p>}
      <form onSubmit={submit}>
        {screen === 'signUp' && <Field label={t.name} name="name" type="text" autoComplete="name" value={name} onChange={setName} maxLength={100} />}
        <Field label={t.email} name="email" type="email" autoComplete="username" value={email} onChange={setEmail} />
        {screen === 'logIn' && <Field label={t.password} name="password" type="password" autoComplete="current-password" value={password} onChange={setPassword} />}
        {screen === 'signUp' && (
          <Field
            label={t.newPassword}
            hint={t.atLeast.replace('{count}', String(MIN_PASSWORD))}
            name="password"
            type="password"
            autoComplete="new-password"
            value={password}
            onChange={setPassword}
            minLength={MIN_PASSWORD}
          />
        )}
        <Wrong>{problem}</Wrong>
        <button type="submit" aria-disabled={busy}>
          {{ logIn: t.logIn, signUp: t.signUp, forgot: t.send }[screen]}
        </button>
      </form>
      {screen === 'logIn' && turn('forgot', t.forgot)}
      {screen === 'logIn' && signUp !== 'closed' && turn('signUp', t.signUp)}
      {screen !== 'logIn' && turn('logIn', screen === 'signUp' ? t.hasAccount : t.back)}
    </>
  );
}

interface LoggedInProps {
  visitors: Visitors;
  visitor: Visitor;
  t: AccountTexts;
}

/** Looks again when someone comes back to this window. */
function useRefresh(visitors: Visitors): void {
  useEffect(() => {
    const look = () => {
      if (document.visibilityState === 'visible') void visitors.refresh().catch(() => {});
    };
    document.addEventListener('visibilitychange', look);
    return () => document.removeEventListener('visibilitychange', look);
  }, [visitors]);
}

function Confirm({ visitors, visitor, t }: LoggedInProps) {
  const { busy, problem, act } = useAct(t);
  const [said, say] = useState('');
  useRefresh(visitors);
  return (
    <>
      <Heading moves>{t.confirm}</Heading>
      <p>{t.openLink.replace('{email}', visitor.email)}</p>
      <button
        type="button"
        aria-disabled={busy}
        onClick={() =>
          void act(async () => {
            say('');
            // When it is confirmed, another screen comes, and nobody sees this.
            await visitors.refresh();
            say(t.notYet);
          })
        }
      >
        {t.opened}
      </button>
      <p role="status">{said}</p>
      <Wrong>{problem}</Wrong>
      <p>
        <button
          type="button"
          className="lampion-turn"
          onClick={() =>
            void act(async () => {
              say('');
              await visitors.confirm(location.href);
              say(t.sentAgain);
            })
          }
        >
          {t.again}
        </button>
      </p>
      <LogOut visitors={visitors} t={t} />
    </>
  );
}

const LogOut = ({ visitors, t }: { visitors: Visitors; t: AccountTexts }) => (
  <p>
    <button type="button" className="lampion-turn" onClick={() => void visitors.logOut()}>
      {t.logOut}
    </button>
  </p>
);

function Inside({ visitors, visitor, t, onDeleted }: LoggedInProps & { onDeleted: () => void }) {
  const status = visitor.status as Exclude<Visitor['status'], 'unconfirmed'>;
  const [password, setPassword] = useState('');
  const { busy, problem, act } = useAct(t);
  useRefresh(visitors);
  const submit = (event: FormEvent) => {
    event.preventDefault();
    void act(async () => {
      await visitors.deleteAccount(password);
      onDeleted();
    });
  };
  return (
    <>
      <Heading moves>{t[status]}</Heading>
      <p>{t[`${status}What`]}</p>
      <p>{t.as.replace('{email}', visitor.email)}</p>
      <LogOut visitors={visitors} t={t} />
      {/* The security rules refuse it for someone without access, because that would undo the choice of the owner. */}
      {status !== 'refused' && (
        <details>
          <summary>{t.delete}</summary>
          <p>{t.deleteWhat}</p>
          <form onSubmit={submit}>
            <input type="email" name="email" autoComplete="username" value={visitor.email} readOnly hidden />
            <Field label={t.password} name="password" type="password" autoComplete="current-password" value={password} onChange={setPassword} />
            <Wrong>{problem}</Wrong>
            <button type="submit" aria-disabled={busy}>
              {t.delete}
            </button>
          </form>
        </details>
      )}
    </>
  );
}
