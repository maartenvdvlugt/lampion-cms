'use server';
import type { Preview } from '@lampion-cms/core';
import { lampion } from '../lampion.ts';
import { Show } from './Show.tsx';

/** The same page, with changes that aren't published yet. Only the admin asks for it. */
export async function show(given: Preview, path: string) {
  return lampion.preview(given, path, (item, from) => <Show item={item} from={from} />);
}
