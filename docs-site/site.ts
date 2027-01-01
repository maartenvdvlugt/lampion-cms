/** What moves on the docs website: the menu on a phone, search, copying code, and remembering ticks. */
import { search, type Found } from '../packages/search/src/search.ts';

const find = <T extends HTMLElement>(selector: string) => document.querySelector<T>(selector)!;
// Next to this file, so it also works on the "not found" page, which is shown at any address.
const nearby = (path: string) => new URL(path, import.meta.url).href;

// ---------- The menu on a phone ----------
const menuButton = find<HTMLButtonElement>('#menu-button');
const openMenu = (open: boolean) => menuButton.setAttribute('aria-expanded', String(open));
menuButton.addEventListener('click', () => openMenu(menuButton.getAttribute('aria-expanded') !== 'true'));

// ---------- Search ----------
const field = find<HTMLInputElement>('#query');
const box = find('#results');
const status = find('search [role=status]');
type Pages = Parameters<typeof search>[0];
let pages: Promise<Pages> | undefined;

const load = (): Promise<Pages> => (pages ??= fetch(nearby('search.json')).then((answer) => {
  if (!answer.ok) throw new Error(`search.json: ${answer.status}`);
  return answer.json() as Promise<Pages>;
}).catch((error: unknown) => {
  pages = undefined; // Try again with the next letter.
  throw error;
}));
field.addEventListener('focus', () => void load().catch(() => {}));

function resultFor({ path, title, excerpt }: Found, pageTitle: string): HTMLLIElement {
  const item = document.createElement('li');
  const link = document.createElement('a');
  link.href = nearby(path);
  const name = document.createElement('strong');
  name.textContent = title;
  link.append(name);
  if (pageTitle) {
    const where = document.createElement('small');
    where.textContent = pageTitle;
    link.append(' ', where);
  }
  const text = document.createElement('span');
  text.append(...excerpt.map((piece) => {
    if (!piece.found) return piece.text;
    const mark = document.createElement('mark');
    mark.textContent = piece.text;
    return mark;
  }));
  link.append(text);
  item.append(link);
  return item;
}

function say(text: string, visible: boolean) {
  status.textContent = text;
  if (!visible) return;
  const note = document.createElement('p');
  note.textContent = text;
  note.ariaHidden = 'true'; // The status above is already read aloud.
  box.replaceChildren(note);
}

async function showResults() {
  const query = field.value;
  box.hidden = query.trim() === '';
  if (box.hidden) return say('', false);
  try {
    const all = await load();
    if (query !== field.value) return; // Someone typed on in the meantime.
    const found = search(all, query, 12);
    if (found.length === 0) return say('Nothing found. Try one other word.', true);
    const titles = new Map(all.map((page) => [page.path, page.description]));
    const list = document.createElement('ul');
    list.append(...found.map((one) => resultFor(one, titles.get(one.path) ?? '')));
    box.replaceChildren(list);
    say(found.length === 1 ? '1 result' : `${found.length} results`, false);
  } catch {
    say('Search doesn’t work right now. Check your connection and try again.', true);
  }
}
field.addEventListener('input', () => void showResults());
field.addEventListener('focus', () => void showResults());

const closeResults = () => { box.hidden = true; };
const links = () => [...box.querySelectorAll('a')];
field.addEventListener('keydown', (event) => {
  if (event.key === 'Enter') links()[0]?.click();
});
find('search').addEventListener('keydown', (event) => {
  if (event.key === 'Escape' && !box.hidden) {
    event.preventDefault(); // Otherwise the browser also empties the field.
    field.focus();
    closeResults();
  }
  if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return;
  const all: HTMLElement[] = [field, ...links()];
  const to = all[all.indexOf(document.activeElement as HTMLElement) + (event.key === 'ArrowDown' ? 1 : -1)];
  if (!to || box.hidden) return;
  event.preventDefault();
  to.focus();
});
// A link to another part of the same page doesn't load anything, so close the list ourselves.
box.addEventListener('click', (event) => { if ((event.target as Element).closest('a')) closeResults(); });
find('search').addEventListener('focusout', (event) => {
  if (event.relatedTarget && !find('search').contains(event.relatedTarget as Node)) closeResults();
});
document.addEventListener('pointerdown', (event) => { if (!find('search').contains(event.target as Node)) closeResults(); });

// ---------- Copy a piece of code ----------
for (const block of document.querySelectorAll<HTMLElement>('.code')) {
  const button = document.createElement('button');
  button.type = 'button';
  button.textContent = 'Copy';
  button.ariaLive = 'polite';
  button.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(block.querySelector('code')!.textContent);
      button.textContent = 'Copied';
    } catch {
      button.textContent = 'Select the text and copy it yourself';
    }
    setTimeout(() => { button.textContent = 'Copy'; }, 2000);
  });
  block.append(button);
}

// ---------- Ticks in a list ----------
const ticks = [...document.querySelectorAll<HTMLInputElement>('.task input')];
if (ticks.length > 0) {
  // By the words and not by the number, so a tick never moves to another line when the list changes.
  const nameOf = (tick: HTMLInputElement) => tick.labels![0]!.textContent.trim();
  const key = `ticks ${location.pathname}`;
  // A browser can refuse to remember anything. The list then still works until you leave.
  const read = (): string[] => { try { return JSON.parse(localStorage.getItem(key) ?? '[]'); } catch { return []; } };
  const save = () => { try { localStorage.setItem(key, JSON.stringify(ticks.filter((tick) => tick.checked).map(nameOf))); } catch { /* see above */ } };

  const note = document.createElement('p');
  note.className = 'ticks';
  note.textContent = 'This browser remembers what you tick. ';
  const clear = document.createElement('button');
  clear.type = 'button';
  clear.textContent = 'Start again';
  clear.addEventListener('click', () => {
    for (const tick of ticks) tick.checked = false;
    save();
    ticks[0]!.focus();
  });
  note.append(clear);

  const before = new Set(read());
  for (const tick of ticks) {
    tick.checked = before.has(nameOf(tick));
    tick.addEventListener('change', save);
  }
  find('article h2').before(note);
}
