/** The admin of Lampion. It runs on its own address and only needs Firebase. */
import type { Config } from '@lampion-cms/core';
import { initializeApp, type FirebaseOptions } from 'firebase/app';
import { browserLocalPersistence, connectAuthEmulator, initializeAuth } from 'firebase/auth';
import { connectFirestoreEmulator, getFirestore } from 'firebase/firestore';
import { StrictMode } from 'react';
import { I18nProvider } from 'react-aria-components';
import { createRoot } from 'react-dom/client';
import './admin.css';
import { Gate } from './Gate.tsx';
import { stayClosed, whyClosed } from './closed.ts';
import { Setup } from './setup.ts';
import { TEXTS } from './texts.ts';

export interface AdminOptions {
  config: Config;
  /** From the Firebase console: Project settings, Your apps. This isn't a secret. */
  firebase: FirebaseOptions;
  /** Who the editor can ask for help. Shown in the menu. */
  help?: { name: string; phone?: string; email?: string };
  /** Only for trying Lampion on your own computer: Firebase's test version, and your local website. */
  local?: { host: string; authPort: number; firestorePort: number; website: string };
}

export function startAdmin(element: HTMLElement, { config, firebase, help, local }: AdminOptions): void {
  const t = TEXTS.en;
  document.documentElement.lang = t.locale;
  document.documentElement.dir = t.direction;
  const website = local?.website ?? config.site.url;
  // Before anything else, so nobody is logged in yet.
  const reason = whyClosed(window, website);
  if (reason !== null) return stayClosed(element, reason, t.closed);

  const app = initializeApp(firebase);
  const auth = initializeAuth(app, { persistence: browserLocalPersistence });
  const db = getFirestore(app);
  if (local) {
    connectAuthEmulator(auth, `http://${local.host}:${local.authPort}`, { disableWarnings: true });
    connectFirestoreEmulator(db, local.host, local.firestorePort);
  }
  createRoot(element).render(
    <StrictMode>
      {/* React Aria has its own texts for screen readers, in the same language. */}
      <I18nProvider locale={t.locale}>
        <Setup value={{ config, t, auth, db, help, website }}>
          <Gate />
        </Setup>
      </I18nProvider>
    </StrictMode>,
  );
}
