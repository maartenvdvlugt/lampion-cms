'use server';
import type { ShowForMember } from '@lampion-cms/next';
import { lampion } from '../lampion.ts';
import { Show } from './Show.tsx';

/**
 * A page that only members may see. This runs for one visitor at a time, with their own login, and
 * Next.js never keeps the answer.
 */
export const showForMember: ShowForMember = async (token, path) => {
  const member = lampion.forMember(token);
  const item = await member.at(path);
  return item && { title: item.title, page: <Show item={item} member={member} /> };
};
