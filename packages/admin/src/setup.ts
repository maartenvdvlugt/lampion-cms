import type { Config } from '@lampion-cms/core';
import type { Auth } from 'firebase/auth';
import type { Firestore } from 'firebase/firestore';
import type { FirebaseStorage } from 'firebase/storage';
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
  /** Photos and files. Null when the developer didn't name a storage bucket. */
  storage: FirebaseStorage | null;
  /** Where the photos are. Another address in Firebase's test version. */
  storageServer: string | undefined;
  /** The address of the website. */
  website: string;
  tellWebsite: TellWebsite;
  help: { name: string; phone?: string; email?: string } | undefined;
  /** Whether owners hear about a new version of Lampion. */
  updates: boolean;
}
/** What the person who is logged in can use. Only hides what won't work: the security rules decide. */
export interface Me {
  uid: string;
  isOwner: boolean;
  /** An owner has switched on uploading. */
  uploads: boolean;
  /** An owner says that Firebase has the Blaze plan, so plug-ins can run. */
  blaze: boolean;
}
const MeContext = createContext<Me>({ uid: '', isOwner: false, uploads: false, blaze: false });
export const MeProvider = MeContext.Provider;
export const useMe = (): Me => useContext(MeContext);

const Context = createContext<SetupValue | null>(null);
export const Setup = Context.Provider;

export function useSetup(): SetupValue {
  const value = useContext(Context);
  if (value === null) throw new Error('This only works inside startAdmin.');
  return value;
}
