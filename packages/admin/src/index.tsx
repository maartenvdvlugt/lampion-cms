/** The admin of Lampion. It runs on its own address and only needs Firebase. */
import type { Config } from '@lampion-cms/core';
import { initializeApp, type FirebaseOptions } from 'firebase/app';
import { browserLocalPersistence, connectAuthEmulator, initializeAuth } from 'firebase/auth';
import { connectFirestoreEmulator, getFirestore } from 'firebase/firestore';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './admin.css';
import { Gate } from './Gate.tsx';
import { Setup } from './setup.ts';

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
  const app = initializeApp(firebase);
  const auth = initializeAuth(app, { persistence: browserLocalPersistence });
  const db = getFirestore(app);
  if (local) {
    connectAuthEmulator(auth, `http://${local.host}:${local.authPort}`, { disableWarnings: true });
    connectFirestoreEmulator(db, local.host, local.firestorePort);
  }
  document.documentElement.lang = 'en';
  createRoot(element).render(
    <StrictMode>
      <Setup value={{ config, auth, db, help, website: local?.website ?? config.site.url }}>
        <Gate />
      </Setup>
    </StrictMode>,
  );
}
