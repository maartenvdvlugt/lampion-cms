/** Who gets to see what: the login, a closed door, or the admin. */
import { COLLECTIONS } from '@lampion-cms/core';
import { onAuthStateChanged, signOut, type User } from 'firebase/auth';
import { doc, onSnapshot } from 'firebase/firestore';
import { useEffect, useState } from 'react';
import { Admin } from './Admin.tsx';
import { Accept, NewLogin } from './Join.tsx';
import { Login } from './Login.tsx';
import { readInviteLink, useHash } from './route.ts';
import { ChooseLanguage } from './language.tsx';
import { useSetup } from './setup.ts';
import { isLanguage } from './texts.ts';
import { Action, Brand, Loading, useTitle } from './ui.tsx';

export function Gate() {
  const { auth, db, setLanguage } = useSetup();
  // `undefined` means: not known yet.
  const [user, setUser] = useState<User | null>();
  const [onTeam, setOnTeam] = useState<boolean>();
  const [role, setRole] = useState('');
  const invite = readInviteLink(useHash());

  useEffect(() => onAuthStateChanged(auth, setUser), [auth]);

  // The rules decide what someone can do. This only closes the screens when someone is removed.
  useEffect(() => {
    setOnTeam(undefined);
    if (!user) return;
    return onSnapshot(
      doc(db, COLLECTIONS.team, user.uid),
      { includeMetadataChanges: true },
      (member) => {
        if (member.exists() || !member.metadata.fromCache) setOnTeam(member.exists());
        setRole(String(member.data()?.role ?? ''));
        // What they chose on another computer or phone.
        const language: unknown = member.data()?.language;
        if (isLanguage(language)) setLanguage(language);
      },
      () => setOnTeam(false),
    );
  }, [db, user, setLanguage]);

  if (user === undefined || (user && onTeam === undefined)) return <Loading />;
  if (user === null) return invite ? <NewLogin key={invite.code} invite={invite} /> : <Login />;
  if (!onTeam && invite) return <Accept key={`${user.uid}-${invite.code}`} invite={invite} user={user} />;
  if (!onTeam) return <NoAccess email={user.email ?? ''} />;
  return <Admin key={user.uid} uid={user.uid} role={role} />;
}

function NoAccess({ email }: { email: string }) {
  const { auth, config, t } = useSetup();
  useTitle(t.logIn.noAccess);
  return (
    <main className="door">
      <Brand />
      <h1>{t.logIn.noAccess}</h1>
      <p>{t.logIn.noAccessFor(email, config.site.name)}</p>
      <Action onPress={() => void signOut(auth)}>{t.menu.logOut}</Action>
      <ChooseLanguage />
    </main>
  );
}
