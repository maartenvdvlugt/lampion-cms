import type { Config } from '@lampion-cms/core';
import type { Auth } from 'firebase/auth';
import type { Firestore } from 'firebase/firestore';
import { createContext, useContext } from 'react';
import type { TellWebsite } from './tell-website.ts';
import type { Language, Texts } from './texts.ts';

/** What every screen can use. */
export interface SetupValue {
  config: Config;
  /** The texts in the language of the admin. */
  t: Texts;
  language: Language;
  setLanguage: (language: Language) => void;
  auth: Auth;
  db: Firestore;
  /** The address of the website. */
  website: string;
  tellWebsite: TellWebsite;
  help: { name: string; phone?: string; email?: string } | undefined;
}
const Context = createContext<SetupValue | null>(null);
export const Setup = Context.Provider;

export function useSetup(): SetupValue {
  const value = useContext(Context);
  if (value === null) throw new Error('This only works inside startAdmin.');
  return value;
}
