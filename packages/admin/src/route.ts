/** Which screen is open. After the # in the address, so any host can serve the admin. */
import { useSyncExternalStore } from 'react';
import { isFixed, type Place } from './content.ts';

export type Route =
  | { screen: 'pages' | 'menu' }
  | { screen: 'list'; list: string }
  /** `at` is the part to go to, such as "fields.hours". */
  | { screen: 'edit'; place: Place; at?: string }
  | { screen: 'translate'; place: Place; language: string }
  | { screen: 'preview'; place: Place; language?: string }
  | { screen: 'check' | 'history'; place: Place }
  | { screen: 'version'; place: Place; version: string };

const at = (place: Place) => (isFixed(place) ? `#/pages/${place.id}` : `#/lists/${place.type}/${place.id}`);
export const to = {
  pages: '#/',
  menu: '#/menu',
  list: (type: string) => `#/lists/${type}`,
  /** Where you find this page or item. */
  overview: (place: Place) => (isFixed(place) ? to.pages : to.list(place.type)),
  edit: (place: Place, part?: string) => `${at(place)}${part ? `/at/${part}` : ''}`,
  check: (place: Place) => `${at(place)}/check`,
  translate: (place: Place, language: string) => `${at(place)}/in/${language}`,
  preview: (place: Place, language?: string) => `${at(place)}/preview${language ? `/${language}` : ''}`,
  history: (place: Place) => `${at(place)}/history`,
  version: (place: Place, version: string) => `${at(place)}/version/${version}`,
};

/** The same ids as in firestore.rules. */
const ID = /^[A-Za-z0-9_-]{1,64}$/;

export function readRoute(hash: string, pages: string[], lists: string[]): Route {
  const [first, ...rest] = hash.replace(/^#\/?/, '').split('/');
  if (first === 'menu') return { screen: 'menu' };
  if (first === 'pages' && rest[0] !== undefined && pages.includes(rest[0])) {
    return inside({ id: rest[0], type: rest[0] }, rest.slice(1));
  }
  if (first === 'lists' && rest[0] !== undefined && lists.includes(rest[0])) {
    const [type, id] = rest;
    return id !== undefined && ID.test(id) && id !== type ? inside({ id, type }, rest.slice(2)) : { screen: 'list', list: type };
  }
  return { screen: 'pages' };
}

function inside(place: Place, [next, value]: string[]): Route {
  if (next === 'check' || next === 'history') return { screen: next, place };
  if (next === 'preview') return value ? { screen: next, place, language: value } : { screen: next, place };
  if (next === 'in' && value) return { screen: 'translate', place, language: value };
  if (next === 'version' && value) return { screen: 'version', place, version: value };
  return next === 'at' && value ? { screen: 'edit', place, at: value } : { screen: 'edit', place };
}

const subscribe = (listener: () => void) => {
  addEventListener('hashchange', listener);
  return () => removeEventListener('hashchange', listener);
};
export const useHash = (): string => useSyncExternalStore(subscribe, () => location.hash);
