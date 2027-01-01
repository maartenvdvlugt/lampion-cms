'use client';
/** What the parts of the website for visitors share: who is logged in, in this browser. */
import type { Connection, Visitor, Visitors } from '@lampion-cms/visitors';
import { useEffect, useState, useSyncExternalStore } from 'react';

/** Firebase's login is large, so visitors only download it on a page that needs it. */
export const loadVisitors = async (connection: Connection): Promise<Visitors> =>
  (await import('@lampion-cms/visitors')).connectVisitors(connection);

/** Says that someone logged in here before. It opens nothing, and only saves the others a download. */
const HINT = 'lampion:visitor';
const nothing = () => () => {};
function readHint(): boolean {
  try {
    return localStorage.getItem(HINT) !== null;
  } catch {
    // A browser can be set to keep nothing.
    return false;
  }
}
function writeHint(isHere: boolean): void {
  try {
    if (isHere) localStorage.setItem(HINT, '1');
    else localStorage.removeItem(HINT);
  } catch {
    // Then the page for members asks to log in again.
  }
}

export interface Here {
  visitors: Visitors | undefined;
  /** `undefined` while it isn't known yet. Null when nobody is logged in. */
  visitor: Visitor | null | undefined;
}
/** `always` also looks when nobody logged in here before. */
export function useVisitor(connection: Connection, language: string, always = false): Here {
  const wasHere = useSyncExternalStore(nothing, readHint, () => false);
  const isNeeded = always || wasHere;
  const [here, setHere] = useState<Here>({ visitors: undefined, visitor: undefined });
  useEffect(() => {
    if (!isNeeded) return;
    let isGone = false;
    let stop = () => {};
    loadVisitors(connection).then(
      (visitors) => {
        if (isGone) return;
        visitors.speak(language);
        stop = visitors.watch((visitor) => {
          writeHint(visitor !== null);
          setHere({ visitors, visitor });
        });
      },
      () => !isGone && setHere({ visitors: undefined, visitor: null }),
    );
    return () => {
      isGone = true;
      stop();
    };
  }, [isNeeded, connection.firebase.projectId, language]);
  return isNeeded ? here : { visitors: undefined, visitor: null };
}
