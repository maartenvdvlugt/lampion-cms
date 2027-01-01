/**
 * A small website without a framework. It shows that Lampion only needs a browser:
 * read from `published`, check it with `parseItem`, and put it on the page.
 *
 * Text goes in with `textContent`, never with `innerHTML`.
 */
import { askForPreview, DAYS, formatsOf, inOrder, parseItem, phoneLink, slugKeys, structuredData, uploadAddress, type Block, type Download, type Image, type Item, type TextPiece } from '@lampion-cms/core';
import { initializeApp } from 'firebase/app';
import { collection, connectFirestoreEmulator, doc, getDoc, getDocs, getFirestore, limit, orderBy, query, where } from 'firebase/firestore/lite';
import config from '../bike-shop/lampion.config.ts';
import { DEMO, LOCAL } from '../local.ts';

const here = decodeURI(location.pathname).replace(/(.)\/$/, '$1');
const db = getFirestore(initializeApp(DEMO));
connectFirestoreEmulator(db, LOCAL.host, LOCAL.firestorePort);

// Inside the admin, this is the page with changes that aren't published yet. For visitors it is null.
const preview = await askForPreview(`http://localhost:${LOCAL.adminPort}`);
const read = async (id: string) =>
  parseItem(config, id, preview?.id === id ? preview.data : (await getDoc(doc(db, 'published', id))).data()).item;

type Shown = Item<(typeof config)['types']>;
type List = 'news' | 'bikes';
const formats = formatsOf(config, config.site.language);

/** Everything visitors may see of a list, in the right order. */
async function readList(type: List): Promise<Shown[]> {
  const published = query(
    collection(db, 'published'),
    where('audience', '==', 'public'),
    where('type', '==', type),
    orderBy('sort', type === 'news' ? 'desc' : 'asc'),
  );
  const items = (await getDocs(published)).docs.flatMap((found) => parseItem(config, found.id, found.data()).item ?? []);
  return type === 'bikes' ? inOrder(config, type, items, (await getDoc(doc(db, 'orders', type))).data()) : items;
}

/** One item at an address such as "/news/spring". */
async function readAt(type: List, slug: string): Promise<Shown | null> {
  // A preview of a new item isn't in the database for visitors yet.
  const shown = preview && parseItem(config, preview.id, preview.data).item;
  if (shown?.path === here) return shown;
  const found = await getDocs(query(
    collection(db, 'published'),
    where('audience', '==', 'public'),
    where('type', '==', type),
    where('slugs', 'array-contains-any', slugKeys(config, config.site.language, slug)),
    limit(5),
  ));
  const items = found.docs.flatMap((one) => parseItem(config, one.id, one.data()).item ?? []);
  const exact = items.find(({ path }) => path === here);
  // An old address goes to the new one.
  if (!exact && items[0]?.path) location.replace(items[0].path);
  return exact ?? null;
}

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
const pages = { home: 'Home', repairs: 'Repairs', about: 'About us', contact: 'Contact', bikesPage: 'Bikes', newsPage: 'News' } as const;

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
const [, type, slug] = /^\/(news|bikes)\/([^/]+)$/.exec(here) ?? [];
const page = name === 'home' ? home : name ? await read(name) : slug ? await readAt(type as List, slug) : null;
if (page === null) {
  add(main, 'h1', 'This page isn’t on the website');
} else {
  document.title = page.type === 'home' ? config.site.name : `${page.title} | ${config.site.name}`;
  add(document.head, 'meta', '', { name: 'description', content: page.description });
  // Tells search engines what this page is about.
  const data = structuredData(config, page, { addressOfUpload });
  if (data) add(document.head, 'script', data, { type: 'application/ld+json' });
  show(page);
  if (page.type === 'newsPage') showList(await readList('news'));
  if (page.type === 'bikesPage') showList(await readList('bikes'));
}

/** A date, a price or nothing. */
function factOf(item: Shown): string {
  if (item.type === 'news' && item.fields.date) return formats.date(item.fields.date);
  if (item.type === 'bikes' && item.fields.price) return formats.price(item.fields.price);
  return '';
}

/** Uploaded in the admin, or part of this website. */
function addressOf(file: Image | Download): string {
  return file.source === 'address' ? file.address : addressOfUpload(file.path);
}
function addressOfUpload(path: string): string {
  return uploadAddress(DEMO.storageBucket, path, `http://${LOCAL.host}:${LOCAL.storagePort}`);
}

function showPhoto(place: Element, photo: Image): void {
  const { alt, decorative, width, height } = photo;
  // With the size known, the page doesn't jump when the photo arrives.
  add(place, 'img', '', { src: addressOf(photo), alt: decorative ? '' : alt, ...(width && height ? { width, height } : {}) });
}

function showList(items: Shown[]): void {
  const list = add(main, 'ul', '', { className: 'items' });
  for (const item of items) {
    const row = add(list, 'li');
    add(add(row, 'h2'), 'a', item.title, { href: item.path ?? '' });
    add(row, 'p', factOf(item));
  }
  if (items.length === 0) add(main, 'p', 'Nothing here right now.');
}

function show(item: NonNullable<typeof page>): void {
  const hero = add(main, 'section', '', { className: 'hero' });
  const words = add(hero, 'div');
  add(words, 'h1', 'heading' in item.fields ? item.fields.heading : item.title);
  if (factOf(item)) add(words, 'p', factOf(item));
  if (item.type === 'home' || item.type === 'repairs' || item.type === 'bikesPage') add(words, 'p', item.fields.text);
  if (item.type === 'contact') {
    const { address, phone, email } = item.fields;
    if (address) add(words, 'p', formatsOf(config, item.language).address(address).join('\n'));
    if (phone) add(add(words, 'p'), 'a', phone, { href: phoneLink(phone) });
    if (email) add(add(words, 'p'), 'a', email, { href: `mailto:${email}` });
  }
  if ('photo' in item.fields && item.fields.photo) showPhoto(hero, item.fields.photo);
  if ('leaflet' in item.fields && item.fields.leaflet) {
    const { leaflet } = item.fields;
    add(add(words, 'p'), 'a', leaflet.label || 'Leaflet', { href: addressOf(leaflet) });
  }
  if (item.type === 'about' || item.type === 'news' || item.type === 'bikes') showBlocks(add(main, 'article'), item.fields.text);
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

/** Rich text is a list of blocks. Every block becomes the HTML that your design needs. */
function showBlocks(place: Element, blocks: Block[]): void {
  for (const block of blocks) {
    if (block.type === 'quote') {
      const quote = add(place, 'figure');
      add(quote, 'blockquote', block.text);
      if (block.source) add(quote, 'figcaption', block.source);
    } else if (block.type === 'button') {
      if (block.link !== null) add(add(place, 'p'), 'a', block.label, { href: block.link, className: 'button' });
    } else if (block.type === 'image') {
      if (block.image === null) continue;
      const figure = add(place, 'figure');
      showPhoto(figure, block.image);
      if (block.caption) add(figure, 'figcaption', block.caption);
    } else {
      for (const part of block.parts) {
        if (part.type === 'paragraph') showText(add(place, 'p'), part.text);
        if (part.type === 'heading') showText(add(place, part.level === 2 ? 'h2' : 'h3'), part.text);
        if (part.type === 'list') {
          const list = add(place, part.style === 'number' ? 'ol' : 'ul');
          for (const item of part.items) showText(add(list, 'li'), item.text);
        }
      }
    }
  }
}

function showText(place: Element, pieces: TextPiece[]): void {
  for (const { text, bold, italic, link } of pieces) {
    let inside = place;
    if (link) inside = add(inside, 'a', '', { href: link });
    if (bold) inside = add(inside, 'strong');
    if (italic) inside = add(inside, 'em');
    inside.append(text);
  }
}
