/** Who gets to see what: the login, a closed door, or the admin. */
import { COLLECTIONS } from '@lampion-cms/core';
import { onAuthStateChanged, signOut, type User } from 'firebase/auth';
import { doc, onSnapshot } from 'firebase/firestore';
import { useEffect, useState } from 'react';
import { Admin } from './Admin.tsx';
import { Login } from './Login.tsx';
import { useSetup } from './setup.ts';
import { Action, Brand, Loading, useTitle } from './ui.tsx';

export function Gate() {
  const { auth, db } = useSetup();
  // `undefined` means: not known yet.
  const [user, setUser] = useState<User | null>();
  const [onTeam, setOnTeam] = useState<boolean>();

  useEffect(() => onAuthStateChanged(auth, setUser), [auth]);

  // The rules decide what someone can do. This only closes the screens when someone is removed.
  useEffect(() => {
    setOnTeam(undefined);
    if (!user) return;
    return onSnapshot(
      doc(db, COLLECTIONS.team, user.uid),
      (member) => {
        if (member.exists() || !member.metadata.fromCache) setOnTeam(member.exists());
      },
      () => setOnTeam(false),
    );
  }, [db, user]);

  if (user === undefined || (user && onTeam === undefined)) return <Loading />;
  if (user === null) return <Login />;
  if (!onTeam) return <NoAccess email={user.email ?? ''} />;
  return <Admin key={user.uid} uid={user.uid} />;
}

function NoAccess({ email }: { email: string }) {
  const { auth, config } = useSetup();
  useTitle('No access');
  return (
    <main className="door">
      <Brand />
      <h1>No access</h1>
      <p>
        {email} can’t change the website of {config.site.name}. Ask the owner for an invitation.
      </p>
      <Action onPress={() => void signOut(auth)}>Log out</Action>
    </main>
  );
}
