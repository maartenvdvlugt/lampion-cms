import { FirebaseError } from 'firebase/app';
import { sendPasswordResetEmail, signInWithEmailAndPassword } from 'firebase/auth';
import { LogIn, Send } from 'lucide-react';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Input, Label, TextField } from 'react-aria-components';
import { useSetup } from './setup.ts';
import { Action, Brand, useTitle } from './ui.tsx';

/** Never says whether an email address has a login, because strangers can ask too. */
function explain(error: unknown): string {
  const code = error instanceof FirebaseError ? error.code : '';
  if (code === 'auth/network-request-failed') return 'No connection. Check your internet and try again.';
  if (code === 'auth/too-many-requests') return 'Too many tries. Wait a few minutes, or choose a new password.';
  if (code === 'auth/user-disabled') return 'This login is switched off. Ask the owner of the website.';
  if (/invalid|wrong|not-found|missing/.test(code)) return 'This email address and password don’t belong together.';
  return 'Logging in didn’t work. Try again in a minute.';
}

export function Login() {
  const { auth, config } = useSetup();
  const [forgot, setForgot] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');
  const [sent, setSent] = useState(false);
  const title = forgot ? 'Choose a new password' : 'Log in';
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
      await sendPasswordResetEmail(auth, email.trim()).catch((error: unknown) => {
        if (!(error instanceof FirebaseError) || error.code !== 'auth/user-not-found') throw error;
      });
      setSent(true);
    } catch (error) {
      const wrongAddress = forgot && error instanceof FirebaseError && error.code === 'auth/invalid-email';
      setProblem(wrongAddress ? 'This isn’t a complete email address.' : explain(error));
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
        {sent ? 'Check your email' : title}
      </h1>
      {sent ? (
        <p>If {email.trim()} has a login, you’ll get an email with a link.</p>
      ) : (
        <form onSubmit={submit}>
          <TextField name="email" type="email" autoComplete="username" value={email} onChange={setEmail} isRequired>
            <Label>Email address</Label>
            <Input className="in" />
          </TextField>
          {!forgot && (
            <TextField name="password" type="password" autoComplete="current-password" value={password} onChange={setPassword} isRequired>
              <Label>Password</Label>
              <Input className="in" />
            </TextField>
          )}
          <p className="err" role="alert">
            {problem}
          </p>
          <Action kind="go" type="submit" icon={forgot ? Send : LogIn} isPending={busy}>
            {forgot ? 'Send me a link' : 'Log in'}
          </Action>
        </form>
      )}
      <Action kind="text" onPress={() => turn(!forgot)}>
        {forgot ? 'Back to log in' : 'Forgot your password?'}
      </Action>
      <p className="soft">{config.site.name}</p>
    </main>
  );
}
