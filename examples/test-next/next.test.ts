/** Uses the example website made with Next.js the way visitors, search engines and editors do. */
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import { chromium, type Browser, type Page } from 'playwright';
import { LOCAL } from '../local.ts';
import { PASSWORD, PEOPLE } from '../seed.ts';
import { buildNext, start } from '../start.ts';

const ADMIN = `http://localhost:${LOCAL.adminPort}`;
const WEBSITE = `http://localhost:${LOCAL.websitePort}`;
const axe = readFileSync(new URL(import.meta.resolve('axe-core/axe.min.js')), 'utf8');

/** While this file exists, Firestore refuses the website. See refuse.js. */
const refused = join(mkdtempSync(join(tmpdir(), 'lampion-')), 'refused');

let browser: Browser;
let stop: () => Promise<void>;
before(async () => {
  // Like a new project: first built without content. Nothing of that may stay in the next build.
  await buildNext();
  process.env.LAMPION_TEST_REFUSE = refused;
  process.env.NODE_OPTIONS = `--import=${new URL('refuse.js', import.meta.url).href}`;
  stop = await start('next built');
  delete process.env.NODE_OPTIONS;
  const installed = process.env.CHROMIUM;
  browser = await chromium.launch(installed ? { executablePath: installed } : {});
});
after(async () => {
  await browser?.close();
  await stop?.();
});

/** What someone without JavaScript gets, such as a search engine or an AI assistant. */
const get = (path: string) => fetch(WEBSITE + path, { redirect: 'manual' });
const htmlOf = async (path: string) => (await get(path)).text();

/** A visitor can still get the page from before, while the website makes the new one. */
async function soon(check: () => Promise<void>): Promise<void> {
  for (const end = Date.now() + 10_000; ; await new Promise((resolve) => setTimeout(resolve, 100))) {
    try {
      return await check();
    } catch (error) {
      if (Date.now() > end) throw error;
    }
  }
}

async function open(address: string): Promise<Page> {
  const context = await browser.newContext({ locale: 'en-GB' });
  context.setDefaultTimeout(15_000);
  const page = await context.newPage();
  page.on('pageerror', (error) => assert.fail(error));
  await page.goto(address);
  return page;
}
async function openAdmin(): Promise<Page> {
  const page = await open(ADMIN);
  await page.getByLabel('Email address').fill(PEOPLE.daan.email);
  await page.getByLabel('Password').fill(PASSWORD);
  await page.getByRole('button', { name: 'Log in' }).click();
  await page.getByRole('heading', { level: 1, name: 'Pages' }).waitFor();
  return page;
}
async function checkAccessibility(page: Page, where: string): Promise<void> {
  await page.evaluate(axe);
  const problems = await page.evaluate(async () => {
    const { axe: checker } = globalThis as unknown as { axe: typeof import('axe-core') };
    const { violations } = await checker.run({ runOnly: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'] });
    return violations.map(({ id, nodes }) => `${id}: ${nodes.map(({ html }) => html).join(' ')}`);
  });
  assert.deepEqual(problems, [], where);
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false, `${where} is too wide`);
}
async function publish(page: Page): Promise<void> {
  await page.getByRole('link', { name: 'Check and publish' }).click();
  const told = page.waitForResponse((answer) => answer.url() === `${WEBSITE}/lampion/refresh` && answer.request().method() === 'POST');
  await page.getByRole('button', { name: 'Publish' }).click();
  assert.equal((await told).status(), 204);
}

test('the text is in the HTML, with what search engines need', async () => {
  const home = await htmlOf('/');
  assert.match(home, /<html lang="en" dir="ltr">/);
  assert.match(home, /<title>Kade Cycles<\/title>/);
  assert.match(home, /Bring it in by ten, ride it home by five/);
  assert.match(home, /"@type":"WebSite"/);

  const contact = await htmlOf('/contact');
  assert.match(contact, /<title>Contact \| Kade Cycles<\/title>/);
  assert.match(contact, /<meta name="description" content="Opening hours, address/);
  assert.match(contact, /<link rel="canonical" href="https:\/\/kadecycles\.example\/contact"/);
  assert.match(contact, /<script type="application\/ld\+json">[^<]*openingHours/);
  assert.match(await htmlOf('/news'), /<title>News \| Kade Cycles<\/title>/);
});

test('a page in another language, and how visitors and search engines find it', async () => {
  const dutch = await htmlOf('/nl/reparaties');
  assert.match(dutch, /<html lang="nl" dir="ltr">/);
  assert.match(dutch, /Reparaties en prijzen/);
  assert.match(dutch, /<title>Reparaties \| Kade Cycles<\/title>/);
  assert.match(dutch, /<link rel="canonical" href="https:\/\/kadecycles\.example\/nl\/reparaties"/);
  for (const html of [dutch, await htmlOf('/repairs')]) {
    for (const [language, path] of [['en', 'repairs'], ['nl', 'nl/reparaties']]) {
      assert.match(html, new RegExp(`<link rel="alternate" hrefLang="${language}" href="https://kadecycles.example/${path}"`, 'i'));
    }
  }
  const news = await htmlOf('/nl/nieuws');
  assert.match(news, /Eerste zondagsrit van het jaar/);
  // "About us" and this post aren't translated.
  assert.doesNotMatch(news, /Winter check|\/about/);
  assert.equal((await get('/nl/about')).status, 404);

  const page = await open(`${WEBSITE}/news/first-sunday-ride-of-the-year`);
  await page.getByRole('link', { name: 'Nederlands' }).click();
  await page.waitForURL(`${WEBSITE}/nl/nieuws/eerste-zondagsrit-van-het-jaar`);
  await page.getByRole('heading', { level: 1, name: 'Eerste zondagsrit van het jaar' }).waitFor();
  assert.equal(await page.evaluate(() => document.documentElement.lang), 'nl');
  await page.context().close();
});

test('visitors search with the keyboard, in their own language, and never find what is not public', async () => {
  const pages = (await (await get('/lampion/search/en')).json()) as { path: string }[];
  assert.ok(pages.some(({ path }) => path === '/repairs'));
  assert.ok(!pages.some(({ path }) => path.startsWith('/club')));
  // A draft that was never published.
  assert.doesNotMatch(JSON.stringify(pages), /A new face in the workshop/);
  assert.equal((await get('/lampion/search/de')).status, 404);

  const page = await open(WEBSITE);
  const loaded: string[] = [];
  page.on('request', (request) => void (request.url().includes('/lampion/search') && loaded.push(request.url())));
  const field = page.getByRole('searchbox', { name: 'Search' });
  await field.click();
  assert.deepEqual(loaded, []);
  await page.keyboard.type('CHAIN new');
  const found = page.getByRole('search').getByRole('link', { name: 'Repairs' });
  await found.waitFor();
  await page.getByRole('status').getByText(/\d+ pages? found/).waitFor();
  assert.deepEqual(loaded, [`${WEBSITE}/lampion/search/en`]);
  for (const width of [1200, 360]) {
    await page.setViewportSize({ width, height: 800 });
    await checkAccessibility(page, 'search');
  }
  await field.press('Escape');
  await found.waitFor({ state: 'detached' });
  await page.keyboard.type('zzz');
  await page.getByText('Nothing found.').waitFor();
  await field.fill('new chain');
  await found.waitFor();
  await page.keyboard.press('Tab');
  await page.keyboard.press('Enter');
  await page.waitForURL(`${WEBSITE}/repairs`);

  await page.goto(`${WEBSITE}/nl`);
  await page.getByRole('searchbox', { name: 'Zoeken' }).fill('ketting');
  await page.getByRole('search').getByRole('link', { name: 'Reparaties' }).waitFor();
  await page.context().close();
});

test('the sitemap has every public page, and nothing else', async () => {
  const sitemap = await htmlOf('/sitemap.xml');
  const paths = [...sitemap.matchAll(/<loc>https:\/\/kadecycles\.example(.*?)<\/loc>/g)].map(([, path]) => path);
  for (const path of ['/', '/contact', '/news', '/news/winter-check-for-twenty-euros']) assert.ok(paths.includes(path), path);
  assert.ok(!paths.some((path) => path?.startsWith('/club')));
  for (const path of paths) assert.equal((await get(path!)).status, 200, path);
  assert.match(await htmlOf('/robots.txt'), /Sitemap: https:\/\/kadecycles\.example\/sitemap\.xml/);
});

test('an address without a page is "not found", also for strange addresses', async () => {
  for (const path of ['/nope', '/news/nope', '/news/%22%3Cscript%3E', '/club/anything', '/news/a/b']) {
    assert.equal((await get(path)).status, 404, path);
  }
  const page = await open(`${WEBSITE}/nope`);
  await page.getByRole('heading', { name: 'This page isn’t on the website' }).waitFor();
  await page.context().close();
});

test('every kind of page is accessible, on a computer and a phone', async () => {
  const page = await open(WEBSITE);
  for (const path of ['/', '/repairs', '/contact', '/about', '/news', '/bikes', '/news/winter-check-for-twenty-euros', '/bikes/city-bike-blue', '/nl', '/nl/contact']) {
    for (const width of [1200, 360]) {
      await page.setViewportSize({ width, height: 800 });
      assert.equal((await page.goto(WEBSITE + path))?.status(), 200, path);
      await checkAccessibility(page, path);
    }
  }
  await page.context().close();
});

test('only the admin can show the website inside itself, and only the admin can ask for a refresh', async () => {
  assert.equal((await get('/')).headers.get('content-security-policy'), `frame-ancestors 'self' ${ADMIN}`);
  const refresh = (headers: Record<string, string>, body = 'contact') => fetch(`${WEBSITE}/lampion/refresh`, { method: 'POST', headers, body });
  assert.equal((await refresh({ Origin: ADMIN })).status, 204);
  assert.equal((await refresh({ Origin: 'https://evil.example' })).status, 403);
  assert.equal((await refresh({})).status, 403);
  for (const type of ['nope', '__proto__', '']) assert.equal((await refresh({ Origin: ADMIN }, type)).status, 400, type);
});

test('preview shows the change, and after publishing visitors see it right away', async () => {
  const page = await openAdmin();
  await page.locator('a.row', { hasText: 'Contact' }).click();
  await page.getByLabel('Heading', { exact: true }).fill('Ring the bell twice');
  await page.getByText('Saved', { exact: true }).waitFor();
  await page.getByRole('link', { name: 'Preview' }).click();
  await page.frameLocator('iframe').getByRole('heading', { level: 1, name: 'Ring the bell twice' }).waitFor();
  assert.match(await htmlOf('/contact'), /Come by the workshop/);

  await publish(page);
  // The admin visited the page already, so the first visitor after that gets the new one.
  await new Promise((resolve) => setTimeout(resolve, 2000));
  const html = await htmlOf('/contact');
  assert.match(html, /Ring the bell twice/);
  assert.doesNotMatch(html, /Come by the workshop/);
  await page.context().close();
});

test('a new post: preview before it is online, publish, change its address and take it off', async () => {
  const page = await openAdmin();
  await page.getByRole('link', { name: 'News', exact: true }).first().click();
  await page.getByRole('link', { name: 'New post' }).click();
  await page.getByLabel('Title', { exact: true }).fill('Éclairs on Friday');
  await page.getByRole('button', { name: 'Today' }).click();
  await page.getByLabel('Topic').selectOption('Workshop');
  await page.getByRole('textbox', { name: 'Text' }).click();
  await page.keyboard.type('Come and taste them.');
  await page.getByText('In Google', { exact: true }).click();
  await page.getByRole('textbox', { name: 'Description in Google' }).fill('Something sweet in the shop.');
  await page.getByText('Saved', { exact: true }).waitFor();
  await page.getByRole('link', { name: 'Preview' }).click();
  await page.frameLocator('iframe').getByText('Come and taste them.').waitFor();
  assert.equal((await get('/news/eclairs-on-friday')).status, 404);

  await publish(page);
  await soon(async () => assert.match(await htmlOf('/news'), /Éclairs on Friday/));
  await soon(async () => assert.match(await htmlOf('/news/eclairs-on-friday'), /Come and taste them\./));
  await soon(async () => assert.match(await htmlOf('/sitemap.xml'), /eclairs-on-friday/));
  await soon(async () => assert.match(await htmlOf('/lampion/search/en'), /Come and taste them\./));

  const rename = async (slug: string) => {
    await page.locator('a.row', { hasText: 'Éclairs' }).click();
    await page.getByText('In Google', { exact: true }).click();
    await page.getByLabel('Address', { exact: true }).fill(slug);
    await page.keyboard.press('Tab');
    await publish(page);
  };
  // In one browser, because browsers remember permanent redirects.
  const visitor = await open(`${WEBSITE}/news/eclairs-on-friday`);
  const arrivesAt = async (path: string) => {
    await visitor.goto(WEBSITE + path);
    await visitor.getByText('Come and taste them.').waitFor();
    return new URL(visitor.url()).pathname;
  };
  await rename('friday-treats');
  await soon(async () => assert.equal((await get('/news/eclairs-on-friday')).status, 307));
  await soon(async () => assert.equal((await get('/news/friday-treats')).status, 200));
  assert.equal(await arrivesAt('/news/eclairs-on-friday'), '/news/friday-treats');
  await rename('eclairs-on-friday');
  await soon(async () => assert.equal((await get('/news/friday-treats')).status, 307));
  await soon(async () => assert.equal((await get('/news/eclairs-on-friday')).status, 200));
  assert.equal(await arrivesAt('/news/friday-treats'), '/news/eclairs-on-friday');

  await page.locator('a.row', { hasText: 'Éclairs' }).click();
  const told = page.waitForResponse(`${WEBSITE}/lampion/refresh`);
  await page.getByRole('button', { name: 'Take off website' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Take off website' }).click();
  await told;
  await soon(async () => assert.equal((await get('/news/eclairs-on-friday')).status, 404));
  await soon(async () => assert.doesNotMatch(await htmlOf('/news'), /Éclairs/));
  await soon(async () => assert.doesNotMatch(await htmlOf('/lampion/search/en'), /Éclairs/));
  await page.context().close();
  await visitor.context().close();
});

test('the website stays online when Firestore refuses, also right after a refresh', async () => {
  const pages = ['/', '/contact', '/news', '/nl/contact', '/sitemap.xml', '/lampion/search/en'];
  const refreshAll = async () => {
    for (const type of ['home', 'contact', 'news']) {
      assert.equal((await fetch(`${WEBSITE}/lampion/refresh`, { method: 'POST', headers: { Origin: ADMIN }, body: type })).status, 204, type);
    }
  };
  for (const path of pages) assert.equal((await get(path)).status, 200, path);
  writeFileSync(refused, '');
  try {
    // A page that nobody asked for before can't be made now. So Firestore really refuses.
    assert.equal((await get('/news/never-asked-before')).status, 500);
    // More than once, because the first visitor makes the website try again.
    for (let round = 0; round < 3; round++) {
      await refreshAll();
      for (const path of pages) assert.equal((await get(path)).status, 200, `${path}, round ${round}`);
      await new Promise((resolve) => setTimeout(resolve, 500));
    }
  } finally {
    rmSync(refused, { force: true });
  }
});

test('a visitor sends a message, and hears it when that doesn’t work', async () => {
  // Before the page runs, and without JavaScript, nothing that someone types can end up in an address.
  assert.match(await htmlOf('/contact'), /<button type="submit" disabled=""[^>]*>Send<\/button>/);

  const page = await open(`${WEBSITE}/contact`);
  const send = page.getByRole('button', { name: 'Send' });
  await page.getByLabel('Your name').fill('  ');
  await page.getByLabel('Your email address').fill('ann@example.com');
  await page.getByLabel('What is it about?').selectOption('A repair');
  await page.getByLabel('Your message').fill('My brake <b>squeaks</b>.');
  const commits: string[] = [];
  page.on('request', (request) => request.method() === 'POST' && commits.push(request.postData() ?? ''));
  // Only spaces isn't a name.
  await send.click();
  assert.equal(await page.evaluate(() => document.activeElement?.getAttribute('name')), 'name');
  assert.deepEqual(commits, []);

  await page.getByLabel('Your name').fill('Ann');
  await page.context().setOffline(true);
  await send.click();
  await page.getByRole('alert').filter({ hasText: 'Your message wasn’t sent.' }).waitFor();
  assert.equal(await page.getByLabel('Your message').inputValue(), 'My brake <b>squeaks</b>.');
  await page.context().setOffline(false);
  await send.click();
  const sent = page.getByText('Thank you. We answer within two days.');
  await sent.waitFor();
  assert.ok(await sent.evaluate((element) => element === document.activeElement));
  assert.equal(new URL(page.url()).search, '');
  await page.context().close();
});
