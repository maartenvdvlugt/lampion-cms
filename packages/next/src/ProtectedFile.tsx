'use client';
/**
 * A photo or file that only members may see. An ordinary address can't say who is asking, so the
 * browser asks for it with the login of the visitor. See `file` in index.tsx.
 */
import type { Connection } from '@lampion-cms/visitors';
import { useEffect, useState, type ComponentProps } from 'react';
import { loadVisitors } from './visitor.ts';

/** The route in your website. See docs/nextjs.md. */
const ROUTE = '/lampion/file';

async function load(connection: Connection, path: string): Promise<Blob> {
  const token = await (await loadVisitors(connection)).token();
  if (token === null) throw new Error('Nobody is logged in.');
  const answer = await fetch(`${ROUTE}?${new URLSearchParams({ path })}`, { headers: { Authorization: `Bearer ${token}` }, cache: 'no-store' });
  if (!answer.ok) throw new Error(`Lampion: the file answered ${answer.status}.`);
  return answer.blob();
}

interface Protected {
  connection: Connection;
  /** Such as "media/members/….jpg". */
  path: string;
}

export function ProtectedPhoto({ connection, path, alt, ...more }: Protected & Omit<ComponentProps<'img'>, 'src'>) {
  const [address, setAddress] = useState<string>();
  useEffect(() => {
    let made: string | undefined;
    let isGone = false;
    load(connection, path).then(
      (blob) => {
        if (!isGone) setAddress((made = URL.createObjectURL(blob)));
      },
      // The description of the photo stays in its place.
      () => {},
    );
    return () => {
      isGone = true;
      setAddress(undefined);
      if (made) URL.revokeObjectURL(made);
    };
  }, [connection.firebase.projectId, path]);
  return <img {...more} {...(address && { src: address })} alt={alt} />;
}

export function ProtectedLink({ connection, path, name, failed, children }: Protected & { name: string; failed: string; children: string }) {
  const [problem, setProblem] = useState('');
  const download = async () => {
    setProblem('');
    try {
      const address = URL.createObjectURL(await load(connection, path));
      Object.assign(document.createElement('a'), { href: address, download: name }).click();
      setTimeout(() => URL.revokeObjectURL(address), 60_000);
    } catch {
      setProblem(failed);
    }
  };
  return (
    <>
      <button type="button" className="lampion-file" onClick={() => void download()}>
        {children}
      </button>
      <span role="alert">{problem}</span>
    </>
  );
}
