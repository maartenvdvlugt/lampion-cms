import { FirebaseError } from 'firebase/app';
import { signInWithEmailAndPassword } from 'firebase/auth';
import { LogIn, Send } from 'lucide-react';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Input, Label, TextField } from 'react-aria-components';
import { forgotPassword } from './emails.ts';
import { ChooseLanguage } from './language.tsx';
import { useSetup } from './setup.ts';
import type { Texts } from './texts.ts';
import { Action, Brand, useTitle } from './ui.tsx';

/** Never says whether an email address has a login, because strangers can ask too. */
function explain({ problem }: Texts['logIn'], error: unknown): string {
  const code = error instanceof FirebaseError ? error.code : '';
  if (code === 'auth/network-request-failed') return problem.offline;
  if (code === 'auth/too-many-requests') return problem.tooMany;
  if (/invalid|wrong|not-found|missing|disabled/.test(code)) return problem.wrong;
  return problem.other;
}

/** `onNew` is for someone with an invitation, who doesn't have a login yet. */
export function Login({ email: start = '', onNew }: { email?: string; onNew?: () => void }) {
  const { auth, config, db, language, t: { logIn: t, join: { newLogin } } } = useSetup();
  const [forgot, setForgot] = useState(false);
  const [email, setEmail] = useState(start);
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');
  const [sent, setSent] = useState(false);
  const title = forgot ? t.newPassword : t.title;
  useTitle(title);

  const heading = useRef<HTMLHeadingElement>(null);
  const first = useRef(true);
  useEffect(() => {
    if (!first.current) heading.current?.focus();
    first.current = false;
  }, [forgot, sent]);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setProblem('');
    try {
      if (!forgot) return await signInWithEmailAndPassword(auth, email.trim(), password);
      await forgotPassword(auth, db, config, email.trim(), language).catch((error: unknown) => {
        if (!(error instanceof FirebaseError) || !/user-(not-found|disabled)/.test(error.code)) throw error;
      });
      setSent(true);
    } catch (error) {
      const wrongAddress = forgot && error instanceof FirebaseError && error.code === 'auth/invalid-email';
      setProblem(wrongAddress ? t.problem.badEmail : explain(t, error));
    } finally {
      setBusy(false);
    }
  };
  const turn = (to: boolean) => {
    setForgot(to);
    setSent(false);
    setProblem('');
  };

  return (
    <main className="door">
      <Brand />
      <h1 ref={heading} tabIndex={-1}>
        {sent ? t.sent : title}
      </h1>
      {sent ? (
        <p>{t.sentTo(email.trim())}</p>
      ) : (
        <form onSubmit={submit}>
          <TextField name="email" type="email" autoComplete="username" value={email} onChange={setEmail} isRequired>
            <Label>{t.email}</Label>
            <Input className="in" />
          </TextField>
          {!forgot && (
            <TextField name="password" type="password" autoComplete="current-password" value={password} onChange={setPassword} isRequired>
              <Label>{t.password}</Label>
              <Input className="in" />
            </TextField>
          )}
          <p className="err" role="alert">
            {problem}
          </p>
          <Action kind="go" type="submit" icon={forgot ? Send : LogIn} isPending={busy}>
            {forgot ? t.send : t.title}
          </Action>
        </form>
      )}
      <Action kind="text" onPress={() => turn(!forgot)}>
        {forgot ? t.back : t.forgot}
      </Action>
      {onNew && (
        <Action kind="text" onPress={onNew}>
          {newLogin}
        </Action>
      )}
      <p className="soft">{config.site.name}</p>
      <ChooseLanguage />
    </main>
  );
}
