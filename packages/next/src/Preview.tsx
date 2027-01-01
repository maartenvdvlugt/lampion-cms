'use client';
/** Shows an editor the page with changes that aren't published yet, inside the admin. */
import { askForPreview, type Preview as Given } from '@lampion-cms/core';
import { usePathname } from 'next/navigation';
import { useEffect, useState, type ReactNode } from 'react';

export interface PreviewProps {
  /** The address of your admin. What any other website sends is ignored. */
  admin: string;
  /** A function in a file with `'use server'`. See `previewOf` in createLampion. */
  show: (given: Given, path: string) => Promise<ReactNode>;
  /** What visitors see. */
  children: ReactNode;
}

/**
 * Put it around the page in your layout. Visitors get `children`, and nothing is asked or sent.
 * Around "not found" too, so that a new item can be previewed before its first time online.
 */
export function Preview({ admin, show, children }: PreviewProps) {
  const path = usePathname();
  const [shown, setShown] = useState<{ path: string; page: ReactNode }>();

  useEffect(() => {
    let gone = false;
    const ask = async () => {
      const given = await askForPreview(admin);
      if (given === null || gone) return;
      const page = await show(given, path);
      // Nothing when the editor went on to another page inside the preview.
      if (page && !gone) setShown({ path, page });
    };
    void ask();
    return () => {
      gone = true;
    };
  }, [admin, show, path]);

  return shown !== undefined && shown.path === path ? shown.page : children;
}
