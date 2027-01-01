/** The admin of Lampion. It runs on its own address and only needs Firebase. */
import type { Config } from '@lampion-cms/core';
import { initializeApp, type FirebaseOptions } from 'firebase/app';
import { browserLocalPersistence, connectAuthEmulator, initializeAuth } from 'firebase/auth';
import { connectFirestoreEmulator, getFirestore } from 'firebase/firestore';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './admin.css';
import { Gate } from './Gate.tsx';
import { stayClosed, whyClosed } from './closed.ts';
import { InLanguage, firstLanguage } from './language.tsx';
import { tellWebsiteAt } from './tell-website.ts';
import { TEXTS } from './texts.ts';

export interface AdminOptions {
  config: Config;
  /** From the Firebase console: Project settings, Your apps. This isn't a secret. */
  firebase: FirebaseOptions;
  /** Who the editor can ask for help. Shown in the menu. */
  help?: { name: string; phone?: string; email?: string };
  /**
   * True when your website is made with `@lampion-cms/next`. Publishing then tells the website to
   * show the change right away. Don't forget its address in `connect-src`, see docs/hosting-the-admin.md.
   */
  refresh?: boolean;
  /** The address of your website while you work on it, such as "http://localhost:3000". Without it: `site.url`. */
  website?: string;
  /** Only for trying Lampion on your own computer: Firebase's test version, and your local website. */
  local?: { host: string; authPort: number; firestorePort: number; website: string };
}

export function startAdmin(element: HTMLElement, { config, firebase, help, refresh = false, local, ...more }: AdminOptions): void {
  const website = more.website ?? local?.website ?? config.site.url;
  // Before anything else, so nobody is logged in yet.
  const reason = whyClosed(window, website);
  if (reason !== null) {
    const language = firstLanguage();
    document.documentElement.lang = language;
    return stayClosed(element, reason, TEXTS[language].closed);
  }

  const app = initializeApp(firebase);
  const auth = initializeAuth(app, { persistence: browserLocalPersistence });
  const db = getFirestore(app);
  if (local) {
    connectAuthEmulator(auth, `http://${local.host}:${local.authPort}`, { disableWarnings: true });
    connectFirestoreEmulator(db, local.host, local.firestorePort);
  }
  const tellWebsite = refresh ? tellWebsiteAt(website) : async () => {};
  createRoot(element).render(
    <StrictMode>
      <InLanguage config={config} auth={auth} db={db} help={help} website={website} tellWebsite={tellWebsite}>
        <Gate />
      </InLanguage>
    </StrictMode>,
  );
}
