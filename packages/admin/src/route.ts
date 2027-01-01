/** Which screen is open. After the # in the address, so any host can serve the admin. */
import { useSyncExternalStore } from 'react';
import { EMAILS, type EmailName } from '@lampion-cms/core';
import { isFixed, type Place } from './content.ts';

export type Route =
  | { screen: 'pages' | 'media' | 'messages' | 'menu' | 'accessibility' | 'help' | 'people' | 'settings' }
  | { screen: 'list'; list: string }
  | { screen: 'email'; name: EmailName }
  /** `at` is the part to go to, such as "fields.hours". With a row or a part of a text: "fields.prices.tyre". */
  | { screen: 'edit'; place: Place; at?: string }
  | { screen: 'translate'; place: Place; language: string; at?: string }
  | { screen: 'preview'; place: Place; language?: string }
  | { screen: 'check' | 'history'; place: Place }
  | { screen: 'version'; place: Place; version: string };

const at = (place: Place) => (isFixed(place) ? `#/pages/${place.id}` : `#/lists/${place.type}/${place.id}`);
export const to = {
  pages: '#/',
  menu: '#/menu',
  media: '#/media',
  messages: '#/messages',
  accessibility: '#/accessibility',
  help: '#/help',
  people: '#/people',
  settings: '#/settings',
  email: (name: EmailName) => `#/settings/${name}`,
  list: (type: string) => `#/lists/${type}`,
  /** Where you find this page or item. */
  overview: (place: Place) => (isFixed(place) ? to.pages : to.list(place.type)),
  edit: (place: Place, part?: string) => `${at(place)}${part ? `/at/${part}` : ''}`,
  check: (place: Place) => `${at(place)}/check`,
  translate: (place: Place, language: string, part?: string) => `${at(place)}/in/${language}${part ? `/at/${part}` : ''}`,
  preview: (place: Place, language?: string) => `${at(place)}/preview${language ? `/${language}` : ''}`,
  history: (place: Place) => `${at(place)}/history`,
  version: (place: Place, version: string) => `${at(place)}/version/${version}`,
};

/** The same ids as in firestore.rules. */
const ID = /^[A-Za-z0-9_-]{1,64}$/;

export function readRoute(hash: string, pages: string[], lists: string[], isOwner = false, mayReadMessages = false): Route {
  const [first, ...rest] = hash.replace(/^#\/?/, '').split('/');
  if (first === 'menu' || first === 'media' || first === 'accessibility' || first === 'help') return { screen: first };
  if (first === 'messages' && mayReadMessages) return { screen: first };
  const email = EMAILS.find((one) => one === rest[0]);
  if (first === 'settings' && isOwner && email) return { screen: 'email', name: email };
  if ((first === 'people' || first === 'settings') && isOwner) return { screen: first };
  if (first === 'pages' && rest[0] !== undefined && pages.includes(rest[0])) {
    return inside({ id: rest[0], type: rest[0] }, rest.slice(1));
  }
  if (first === 'lists' && rest[0] !== undefined && lists.includes(rest[0])) {
    const [type, id] = rest;
    return id !== undefined && ID.test(id) && id !== type ? inside({ id, type }, rest.slice(2)) : { screen: 'list', list: type };
  }
  return { screen: 'pages' };
}

function inside(place: Place, [next, value, ...rest]: string[]): Route {
  if (next === 'check' || next === 'history') return { screen: next, place };
  if (next === 'preview') return value ? { screen: next, place, language: value } : { screen: next, place };
  if (next === 'in' && value) {
    const part = rest[0] === 'at' ? rest[1] : undefined;
    return { screen: 'translate', place, language: value, ...(part && { at: part }) };
  }
  if (next === 'version' && value) return { screen: 'version', place, version: value };
  return next === 'at' && value ? { screen: 'edit', place, at: value } : { screen: 'edit', place };
}

export interface InviteCode {
  code: string;
  /** Filled in for them. The security rules check that it is really theirs. */
  email: string;
}
/** The link that an owner sends. What is after the # never reaches the server of the admin. */
export const inviteLink = (admin: string, { code, email }: InviteCode): string =>
  `${admin.replace(/#.*$/, '')}#/join/${code}/${encodeURIComponent(email)}`;

export function readInviteLink(hash: string): InviteCode | null {
  const [, code, email = ''] = /^#\/join\/([A-Za-z0-9_-]{20,64})(?:\/([^/]*))?$/.exec(hash) ?? [];
  if (code === undefined) return null;
  try {
    return { code, email: decodeURIComponent(email) };
  } catch {
    return { code, email: '' };
  }
}

const subscribe = (listener: () => void) => {
  addEventListener('hashchange', listener);
  return () => removeEventListener('hashchange', listener);
};
export const useHash = (): string => useSyncExternalStore(subscribe, () => location.hash);
