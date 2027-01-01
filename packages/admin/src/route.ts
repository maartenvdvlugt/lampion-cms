/** Which screen is open. After the # in the address, so any host can serve the admin. */
import { useSyncExternalStore } from 'react';

export type Route =
  | { screen: 'pages' | 'menu' }
  /** `at` is the part to go to, such as "fields.hours". */
  | { screen: 'edit'; page: string; at?: string }
  | { screen: 'check'; page: string };

export const to = {
  pages: '#/',
  menu: '#/menu',
  edit: (page: string, at?: string) => `#/pages/${page}${at ? `/at/${at}` : ''}`,
  check: (page: string) => `#/pages/${page}/check`,
};

export function readRoute(hash: string, pages: string[]): Route {
  const [first, page, next, at] = hash.replace(/^#\/?/, '').split('/');
  if (first === 'menu') return { screen: 'menu' };
  if (first !== 'pages' || page === undefined || !pages.includes(page)) return { screen: 'pages' };
  if (next === 'check') return { screen: 'check', page };
  return next === 'at' && at ? { screen: 'edit', page, at } : { screen: 'edit', page };
}

const subscribe = (listener: () => void) => {
  addEventListener('hashchange', listener);
  return () => removeEventListener('hashchange', listener);
};
export const useHash = (): string => useSyncExternalStore(subscribe, () => location.hash);
