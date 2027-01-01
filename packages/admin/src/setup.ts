import type { Config } from '@lampion-cms/core';
import type { Auth } from 'firebase/auth';
import type { Firestore } from 'firebase/firestore';
import { createContext, useContext } from 'react';

/** What doesn't change while the admin is open. */
export interface SetupValue {
  config: Config;
  auth: Auth;
  db: Firestore;
  /** The address of the website. */
  website: string;
  help: { name: string; phone?: string; email?: string } | undefined;
}
const Context = createContext<SetupValue | null>(null);
export const Setup = Context.Provider;

export function useSetup(): SetupValue {
  const value = useContext(Context);
  if (value === null) throw new Error('This only works inside startAdmin.');
  return value;
}
