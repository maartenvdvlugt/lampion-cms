/**
 * A small website without a framework. It shows that Lampion only needs a browser:
 * read from `published`, check it with `parseItem`, and put it on the page.
 *
 * Text goes in with `textContent`, never with `innerHTML`.
 */
import { askForPreview, DAYS, formatsOf, parseItem, phoneLink, structuredData } from '@lampion-cms/core';
import { initializeApp } from 'firebase/app';
import { connectFirestoreEmulator, doc, getDoc, getFirestore } from 'firebase/firestore/lite';
import config from '../bike-shop/lampion.config.ts';
import { DEMO, LOCAL } from '../local.ts';

const db = getFirestore(initializeApp(DEMO));
connectFirestoreEmulator(db, LOCAL.host, LOCAL.firestorePort);

// Inside the admin, this is the page with changes that aren't published yet. For visitors it is null.
const preview = await askForPreview(`http://localhost:${LOCAL.adminPort}`);
const read = async (id: string) =>
  parseItem(config, id, preview?.id === id ? preview.data : (await getDoc(doc(db, 'published', id))).data()).item;

function add<Name extends keyof HTMLElementTagNameMap>(
  parent: Element,
  name: Name,
  text = '',
  more: Partial<HTMLElementTagNameMap[Name]> = {},
): HTMLElementTagNameMap[Name] {
  const element = Object.assign(document.createElement(name), more);
  if (text) element.textContent = text;
  parent.append(element);
  return element;
}

const main = document.querySelector('main')!;
const nav = document.querySelector('nav')!;
const notice = document.querySelector<HTMLElement>('#notice')!;
const pages = { home: 'Home', repairs: 'Repairs', contact: 'Contact', newsPage: 'News' } as const;

const here = location.pathname.replace(/(.)\/$/, '$1');
for (const [name, label] of Object.entries(pages)) {
  const { path } = config.types[name as keyof typeof pages];
  const link = add(nav, 'a', label, { href: path });
  if (path === here) link.ariaCurrent = 'page';
}

const home = await read('home');
if (home?.type === 'home' && home.fields.notice) {
  notice.textContent = home.fields.notice;
  notice.hidden = false;
}

const name = Object.keys(pages).find((page) => config.types[page as keyof typeof pages].path === here);
const page = name === 'home' ? home : name ? await read(name) : null;
if (page === null) {
  add(main, 'h1', 'This page isn’t on the website');
} else {
  document.title = page.type === 'home' ? config.site.name : `${page.title} | ${config.site.name}`;
  add(document.head, 'meta', '', { name: 'description', content: page.description });
  // Tells search engines what this page is about.
  const data = structuredData(config, page);
  if (data) add(document.head, 'script', data, { type: 'application/ld+json' });
  show(page);
}

function show(item: NonNullable<typeof page>): void {
  const hero = add(main, 'section', '', { className: 'hero' });
  const words = add(hero, 'div');
  add(words, 'h1', 'heading' in item.fields ? item.fields.heading : item.title);
  if (item.type === 'home' || item.type === 'repairs') add(words, 'p', item.fields.text);
  if (item.type === 'contact') {
    const { address, phone, email } = item.fields;
    if (address) add(words, 'p', formatsOf(config, item.language).address(address).join('\n'));
    if (phone) add(add(words, 'p'), 'a', phone, { href: phoneLink(phone) });
    if (email) add(add(words, 'p'), 'a', email, { href: `mailto:${email}` });
  }
  // Uploaded photos come with the Media screen of the admin.
  if ('photo' in item.fields && item.fields.photo?.source === 'address') {
    const { address, alt, decorative } = item.fields.photo;
    add(hero, 'img', '', { src: address, alt: decorative ? '' : alt });
  }
  if (item.type === 'repairs') {
    add(main, 'h2', 'What it costs');
    const list = add(main, 'dl');
    for (const { name: repair, price } of item.fields.prices) {
      const row = add(list, 'div');
      add(row, 'dt', repair);
      add(row, 'dd', price);
    }
  }
  if (item.type === 'contact') {
    add(main, 'h2', 'Opening hours');
    const list = add(main, 'dl');
    for (const day of DAYS) {
      const row = add(list, 'div');
      add(row, 'dt', day);
      add(row, 'dd', item.fields.hours[day].map(({ from, to }) => `${from} to ${to}`).join(', ') || 'closed');
    }
  }
}
