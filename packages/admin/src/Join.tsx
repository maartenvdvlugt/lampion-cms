/** For someone who opens an invitation: make a login, confirm the email address, and join. */
import { FirebaseError } from 'firebase/app';
import { createUserWithEmailAndPassword, sendEmailVerification, signOut, type Auth, type User } from 'firebase/auth';
import { ArrowRight, MailCheck, Send } from 'lucide-react';
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { Input, Label, Text, TextField } from 'react-aria-components';
import { ChooseLanguage } from './language.tsx';
import { Login } from './Login.tsx';
import type { InviteCode } from './route.ts';
import { useSetup } from './setup.ts';
import { join, readInvite, type Invite } from './team.ts';
import { Action, Brand, Loading, useTitle } from './ui.tsx';

const MIN_PASSWORD = 12; // The same as in docs/set-up.md.
const codeOf = (error: unknown) => (error instanceof FirebaseError ? error.code : '');

/** The link in the email comes back to the invitation. Also when it is opened on another phone or computer. */
async function askToConfirm(user: User): Promise<void> {
  try {
    await sendEmailVerification(user, { url: location.href });
  } catch (error) {
    // The developer forgot to add the address of the admin in Firebase. The email works without it too.
    if (!/continue-ur[il]/.test(codeOf(error))) throw error;
    await sendEmailVerification(user);
  }
}

function Door({ title, children }: { title: string; children: ReactNode }) {
  const heading = useRef<HTMLHeadingElement>(null);
  useTitle(title);
  useEffect(() => heading.current?.focus(), [title]);
  return (
    <main className="door">
      <Brand />
      <h1 ref={heading} tabIndex={-1}>
        {title}
      </h1>
      {children}
      <ChooseLanguage />
    </main>
  );
}

/** Nobody is logged in yet. */
export function NewLogin({ invite }: { invite: InviteCode }) {
  const { auth, config, t } = useSetup();
  const [has, setHas] = useState(false);
  const [email, setEmail] = useState(invite.email);
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');
  if (has) return <Login email={email} onNew={() => setHas(false)} />;

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setProblem('');
    try {
      const { user } = await createUserWithEmailAndPassword(auth, email.trim(), password);
      // This screen is gone now. The next one has a button to send the email again.
      await askToConfirm(user).catch(() => {});
    } catch (error) {
      const code = codeOf(error);
      setProblem(
        code === 'auth/email-already-in-use' ? t.join.hasLogin
        : code === 'auth/invalid-email' ? t.logIn.problem.badEmail
        : code === 'auth/network-request-failed' ? t.logIn.problem.offline
        : /password/.test(code) ? t.join.weak
        : t.join.failed,
      );
      setBusy(false);
    }
  };
  return (
    <Door title={t.join.title(config.site.name)}>
      <form onSubmit={submit}>
        <TextField name="email" type="email" autoComplete="username" value={email} onChange={setEmail} isRequired>
          <Label>{t.logIn.email}</Label>
          <Input className="in" />
        </TextField>
        <TextField
          name="password"
          type="password"
          autoComplete="new-password"
          value={password}
          onChange={setPassword}
          minLength={MIN_PASSWORD}
          isRequired
        >
          <Label>{t.logIn.newPassword}</Label>
          <Input className="in" />
          <Text slot="description" className="soft">
            {t.join.atLeast(MIN_PASSWORD)}
          </Text>
        </TextField>
        <p className="err" role="alert">
          {problem}
        </p>
        <Action kind="go" type="submit" icon={ArrowRight} isPending={busy}>
          {t.join.next}
        </Action>
      </form>
      <Action kind="text" onPress={() => setHas(true)}>
        {t.join.logIn}
      </Action>
    </Door>
  );
}

/** Logged in, but not on the team yet. */
export function Accept({ invite, user }: { invite: InviteCode; user: User }) {
  const { auth, t } = useSetup();
  const [confirmed, setConfirmed] = useState(user.emailVerified);
  if (confirmed) return <Welcome code={invite.code} user={user} auth={auth} />;
  return <Confirm user={user} auth={auth} label={t.join.confirm} onConfirmed={() => setConfirmed(true)} />;
}

/** Looks again when someone comes back to this window, and every few seconds. */
function Confirm({ user, auth, label, onConfirmed }: { user: User; auth: Auth; label: string; onConfirmed: () => void }) {
  const { t } = useSetup();
  const [said, say] = useState('');
  const [busy, setBusy] = useState(false);
  const look = async (): Promise<boolean> => {
    await user.reload();
    if (!user.emailVerified) return false;
    // The security rules read this from the login itself, so that has to be renewed.
    await user.getIdToken(true);
    onConfirmed();
    return true;
  };
  useEffect(() => {
    const quietly = () => {
      if (document.visibilityState === 'visible') void look().catch(() => {});
    };
    const timer = setInterval(quietly, 5000);
    document.addEventListener('visibilitychange', quietly);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', quietly);
    };
  }, [user]);
  const act = async (what: () => Promise<string>) => {
    setBusy(true);
    say('');
    say(await what().catch((error: unknown) =>
      codeOf(error) === 'auth/too-many-requests' ? t.join.tooMany
      : codeOf(error) === 'auth/network-request-failed' ? t.logIn.problem.offline
      : t.join.failed,
    ));
    setBusy(false);
  };
  return (
    <Door title={label}>
      <p>{t.join.openLink(user.email ?? '')}</p>
      <Action kind="go" icon={MailCheck} isPending={busy} onPress={() => void act(async () => ((await look()) ? '' : t.join.notYet))}>
        {t.join.done}
      </Action>
      <p role="status">{said}</p>
      <Action kind="text" icon={Send} onPress={() => void act(() => askToConfirm(user).then(() => t.join.sentAgain))}>
        {t.join.again}
      </Action>
      <Action kind="text" onPress={() => void signOut(auth)}>
        {t.join.other}
      </Action>
    </Door>
  );
}

function Welcome({ code, user, auth }: { code: string; user: User; auth: Auth }) {
  const { config, db, t } = useSetup();
  const [invite, setInvite] = useState<Invite | null | 'failed'>();
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');
  useEffect(() => {
    readInvite(db, code).then(setInvite, () => setInvite('failed'));
  }, [db, code]);

  if (invite === undefined) return <Loading />;
  if (invite === null || invite === 'failed') {
    return (
      <Door title={invite === null ? t.join.notValid : t.join.failed}>
        {invite === null && <p>{t.join.notValidWhy(user.email ?? '')}</p>}
        <Action onPress={() => void signOut(auth)}>{t.join.other}</Action>
      </Door>
    );
  }
  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setProblem('');
    try {
      await join(db, user, invite, name);
      // The invitation is used up, so the link shouldn't stay in the address.
      location.replace('#/');
    } catch {
      setProblem(t.join.failed);
      setBusy(false);
    }
  };
  return (
    <Door title={t.join.welcome}>
      <p>{t.join.as(config.site.name, invite.role === 'owner' ? 'owner' : 'editor')}</p>
      <form onSubmit={submit}>
        <TextField name="name" autoComplete="name" value={name} onChange={setName} maxLength={100} isRequired>
          <Label>{t.join.name}</Label>
          <Input className="in" dir="auto" />
        </TextField>
        <p className="err" role="alert">
          {problem}
        </p>
        <Action kind="go" type="submit" icon={ArrowRight} isPending={busy}>
          {t.join.start}
        </Action>
      </form>
    </Door>
  );
}
