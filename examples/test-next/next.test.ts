/** Uses the example website made with Next.js the way visitors, search engines and editors do. */
import assert from 'node:assert/strict';
import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import { chromium, type Browser, type Page } from 'playwright';
import { DEMO, LOCAL } from '../local.ts';
import { PASSWORD, PEOPLE, VISITORS } from '../seed.ts';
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
  // What an editor filled in as "Title in Google".
  assert.match(home, /<title>Kade Cycles: bike repairs in Oudewaard<\/title>/);
  assert.match(home, /<meta property="og:title" content="Kade Cycles: bike repairs in Oudewaard"/);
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
  assert.equal((await refresh({ Origin: ADMIN }, 'contact'.padEnd(5_000_000))).status, 413);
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

test('related items: what is published, renamed or taken off changes on the pages that point to it', async () => {
  const PATH = '/news/first-sunday-ride-of-the-year';
  const first = await htmlOf(PATH);
  assert.match(first, /Read more/);
  assert.match(first, /href="\/repairs">/);
  assert.doesNotMatch(first, /new face/i);
  // In Dutch only what is in Dutch.
  const dutch = await htmlOf('/nl/nieuws/eerste-zondagsrit-van-het-jaar');
  assert.match(dutch, /Lees ook/);
  assert.match(dutch, /href="\/nl\/reparaties">/);
  assert.doesNotMatch(dutch, /Winter check/);

  const page = await openAdmin();
  await page.goto(`${ADMIN}/#/lists/news/winter-check`);
  await page.getByLabel('Title', { exact: true }).fill('Winter check for a tenner');
  await publish(page);
  await soon(async () => assert.match(await htmlOf(PATH), /Winter check for a tenner/));

  await page.goto(`${ADMIN}/#/lists/news/new-colleague`);
  await page.getByLabel('Title', { exact: true }).waitFor();
  await page.getByRole('button', { name: 'Today' }).click();
  await page.getByText('Saved', { exact: true }).waitFor();
  await publish(page);
  await soon(async () => assert.match(await htmlOf(PATH), /new face/i));
  await page.goto(`${ADMIN}/#/lists/news/new-colleague`);
  const told = page.waitForResponse(`${WEBSITE}/lampion/refresh`);
  await page.getByRole('button', { name: 'Take off website' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Take off website' }).click();
  await told;
  await soon(async () => assert.doesNotMatch(await htmlOf(PATH), /new face/i));
  await page.context().close();
});

test('a review has no page of its own: the preview of the home page shows it, and only to the editor', async () => {
  const page = await openAdmin();
  const website = page.frameLocator('iframe');
  await page.goto(`${ADMIN}/#/pages/home`);
  await page.getByLabel('Introduction', { exact: true }).fill('Only a draft, the best bell.');
  await page.getByText('Saved', { exact: true }).waitFor();
  await page.getByRole('link', { name: 'Reviews', exact: true }).first().click();
  await page.getByRole('link', { name: 'New review' }).click();
  await page.getByLabel('Name', { exact: true }).fill('Bo');
  await page.getByLabel('What they say', { exact: true }).fill('The best bell in town.');
  await page.getByText('Saved', { exact: true }).waitFor();
  await page.getByRole('link', { name: 'Preview' }).click();
  await website.getByText('The best bell in town.').waitFor();
  // In the order of the website: from A to Z.
  assert.deepEqual(await website.locator('figcaption').allTextContents(), ['Anna', 'Bo', 'Joost']);
  // Nobody else gets it, also not while the preview is being made, and a new page doesn't keep it.
  await fetch(`${WEBSITE}/lampion/refresh`, { method: 'POST', headers: { Origin: ADMIN }, body: 'reviews' });
  const others: string[] = [];
  const reading = (async () => {
    for (let i = 0; i < 120; i++) others.push(...(await Promise.all([htmlOf('/'), htmlOf('/nl')])));
  })();
  // The website makes new pages in the same moment as the preview, over and over.
  for (let i = 0; i < 8; i++) {
    await fetch(`${WEBSITE}/lampion/refresh`, { method: 'POST', headers: { Origin: ADMIN }, body: i % 2 ? 'reviews' : 'home' });
    await page.reload();
    await website.getByText('The best bell in town.').waitFor();
    await website.getByText('Only a draft, the best bell.').waitFor();
  }
  await reading;
  for (const html of others) assert.doesNotMatch(html, /best bell/);

  // The home page itself shows it in the preview too, and says so.
  await page.goto(`${ADMIN}/#/pages/home/preview`);
  await page.getByText('Also shows: Bo.').waitFor();
  await website.getByText('The best bell in town.').waitFor();

  await page.goto(`${ADMIN}/#/lists/reviews`);
  await page.locator('a.row', { hasText: 'Bo' }).click();
  await publish(page);
  await soon(async () => assert.match(await htmlOf('/'), /best bell/));
  await page.context().close();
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
  await page.getByRole('group', { name: 'When can you come by?' }).getByLabel('On Saturday').check();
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
  assert.match(commits.at(-1)!, /saturday/);
  await page.context().close();
});

// ---------- Pages for members ----------

/** Only in what members may see. */
const SECRET = /code is 1882|Along the old dyke|Welcome, riders|Night ride/;

async function logInOnWebsite(page: Page, email: string, password = PASSWORD): Promise<void> {
  await page.getByLabel('Email address').fill(email);
  await page.getByLabel('Password').fill(password);
  await page.getByRole('button', { name: 'Log in' }).click();
}
/** What Firebase sent by email. Its test version keeps them. */
async function linkFor(email: string, requestType: string): Promise<string> {
  const answer = await fetch(`http://${LOCAL.host}:${LOCAL.authPort}/emulator/v1/projects/${DEMO.projectId}/oobCodes`);
  const { oobCodes } = (await answer.json()) as { oobCodes: { email: string; requestType: string; oobLink: string }[] };
  const found = oobCodes.findLast((one) => one.email === email && one.requestType === requestType);
  assert.ok(found, `No ${requestType} email for ${email}`);
  return found.oobLink;
}
/** Changes the database without any rules. */
const change = async (path: string, fields: object) => {
  const mask = Object.keys(fields).map((name) => `updateMask.fieldPaths=${name}`).join('&');
  const answer = await fetch(`http://${LOCAL.host}:${LOCAL.firestorePort}/v1/projects/${DEMO.projectId}/databases/(default)/documents/${path}?${mask}`, {
    method: 'PATCH', headers: { Authorization: 'Bearer owner' }, body: JSON.stringify({ fields }),
  });
  assert.ok(answer.ok, await answer.text());
};

test('what is for members is nowhere for someone without a login', async () => {
  for (const path of ['/club', '/club/along-the-old-dyke']) {
    const answer = await get(path);
    assert.equal(answer.status, 404, path);
    assert.doesNotMatch(await answer.text(), SECRET, path);
    // What Next.js fetches for a click on a link.
    const data = await fetch(WEBSITE + path, { headers: { RSC: '1' } });
    assert.doesNotMatch(await data.text(), SECRET, path);
  }
  for (const path of ['/', '/news', '/account', '/sitemap.xml', '/robots.txt', '/lampion/search/en', '/lampion/search/nl']) assert.doesNotMatch(await htmlOf(path), SECRET, path);
  assert.doesNotMatch(await htmlOf('/sitemap.xml'), /club|account/);
  assert.match(await htmlOf('/account'), /<meta name="robots" content="noindex"/);
  assert.equal((await get('/lampion/file?path=media/members/aaaaaaaaaaaaaaaaaaaa.jpg')).status, 401);
});

test('a member logs in, sees what is for members, and logs out', async () => {
  const page = await open(`${WEBSITE}/club/along-the-old-dyke`);
  await page.getByRole('heading', { level: 1, name: 'This page is for members' }).waitFor();
  await checkAccessibility(page, 'for members');
  await page.getByRole('main').getByRole('link', { name: 'Log in' }).click();
  await page.getByRole('heading', { level: 1, name: 'Log in' }).waitFor();
  await checkAccessibility(page, 'log in');
  await logInOnWebsite(page, VISITORS.mila.email, 'not-her-password');
  await page.getByText('This email address and password don’t work.').waitFor();

  const answers: Promise<[string, string | undefined, string]>[] = [];
  page.on('response', (answer) => {
    if (answer.request().method() !== 'POST' || !answer.url().startsWith(WEBSITE)) return;
    answers.push(answer.text().then((text) => [answer.url(), answer.headers()['cache-control'], text] as const).then((all) => [...all]));
  });
  await logInOnWebsite(page, VISITORS.mila.email);
  // Back at the page where she came from.
  await page.getByText('The code is 1882.').waitFor();
  assert.equal(new URL(page.url()).pathname, '/club/along-the-old-dyke');
  assert.equal(await page.title(), 'Along the old dyke | Kade Cycles');
  await checkAccessibility(page, 'a ride');
  const withSecret = (await Promise.all(answers)).filter(([, , text]) => SECRET.test(text));
  assert.ok(withSecret.length > 0);
  for (const [url, cache] of withSecret) assert.match(cache ?? '', /no-store/, url);

  await page.getByRole('navigation').getByRole('link', { name: 'Club' }).click();
  await page.getByRole('link', { name: 'Along the old dyke' }).waitFor();
  assert.equal(await page.getByText('Night ride').count(), 0); // Not published.
  await page.reload();
  await page.getByText('Please keep them between us.').waitFor();
  // Someone else who asks for the same page right after her gets nothing.
  assert.doesNotMatch(await htmlOf('/club'), SECRET);
  await page.goto(`${WEBSITE}/nope`);
  await page.getByRole('heading', { name: 'This page isn’t on the website' }).waitFor();

  // Logging out in one window closes the page in the other.
  await page.goto(`${WEBSITE}/club`);
  await page.getByText('Please keep them between us.').waitFor();
  const other = await page.context().newPage();
  await other.goto(`${WEBSITE}/account`);
  await other.getByRole('heading', { name: 'You’re logged in' }).waitFor();
  await checkAccessibility(other, 'account');
  await other.getByRole('button', { name: 'Log out' }).click();
  await other.getByRole('heading', { name: 'Log in' }).waitFor();
  await page.getByRole('heading', { name: 'This page is for members' }).waitFor();
  assert.equal(await page.getByText('Please keep them between us.').count(), 0);

  // What the server kept on its disk.
  const folder = new URL('../nextjs/.next/', import.meta.url);
  const kept = readdirSync(folder, { recursive: true, withFileTypes: true }).filter((one) => one.isFile());
  assert.ok(kept.length > 100);
  for (const one of kept) assert.ok(!SECRET.test(readFileSync(`${one.parentPath}/${one.name}`, 'utf8')), `${one.parentPath}/${one.name}`);
  await page.context().close();
});

test('someone signs up, confirms their address, waits for approval, and deletes their account', async () => {
  const email = 'ola@example.com';
  const page = await open(`${WEBSITE}/account?to=//evil.example`);
  await page.getByRole('button', { name: 'Create an account' }).click();
  await page.getByText('We look at every request ourselves').waitFor();
  await checkAccessibility(page, 'sign up');
  await page.getByLabel('Your name').fill('Ola');
  await page.getByLabel('Email address').fill(email);
  await page.getByLabel('Choose a password').fill('a-long-password');
  await page.getByRole('button', { name: 'Create an account' }).click();
  await page.getByRole('heading', { name: 'Confirm your email address' }).waitFor();
  await checkAccessibility(page, 'confirm');
  await page.getByRole('button', { name: 'I opened the link' }).click();
  await page.getByText('Your address isn’t confirmed yet.').waitFor();
  assert.equal((await fetch(await linkFor(email, 'VERIFY_EMAIL'), { redirect: 'manual' })).status < 400, true);
  await page.getByRole('button', { name: 'I opened the link' }).click();
  await page.getByRole('heading', { name: 'Your request is in' }).waitFor();

  await page.goto(`${WEBSITE}/club`);
  await page.getByRole('main').getByRole('link', { name: 'Your request is in' }).click();
  await page.getByText('Logged in as ola@example.com').waitFor();
  await page.getByText('Delete my account').first().click();
  await checkAccessibility(page, 'delete');
  await page.getByLabel('Password').fill('wrong-password');
  await page.getByRole('button', { name: 'Delete my account' }).click();
  await page.getByText('This email address and password don’t work.').waitFor();
  await page.getByLabel('Password').fill('a-long-password');
  await page.getByRole('button', { name: 'Delete my account' }).click();
  await page.getByRole('heading', { name: 'Your account is gone' }).waitFor();
  await page.reload();
  await logInOnWebsite(page, email, 'a-long-password');
  await page.getByText('This email address and password don’t work.').waitFor();
  await page.context().close();
});

test('a forgotten password: the same answer whether someone has an account or not', async () => {
  for (const email of [VISITORS.sem.email, 'nobody@example.com']) {
    const page = await open(`${WEBSITE}/nl/account`);
    await page.getByRole('button', { name: 'Wachtwoord vergeten?' }).click();
    await page.getByLabel('E-mailadres').fill(email);
    await page.getByRole('button', { name: 'Stuur me een link' }).click();
    await page.getByText(`Als ${email} een account heeft, krijg je een mail met een link.`).waitFor();
    await page.context().close();
  }
  await linkFor(VISITORS.sem.email, 'PASSWORD_RESET');
});

test('a forgotten password: the website asks for its own email when an owner switched that on', async () => {
  await change('plugins/email', { workedAt: { timestampValue: new Date().toISOString() } });
  await change('settings/emails', { own: { booleanValue: true } });
  const page = await open(`${WEBSITE}/nl/account`);
  const email = 'someone.else@example.com';
  await page.getByRole('button', { name: 'Wachtwoord vergeten?' }).click();
  await page.getByLabel('E-mailadres').fill(email);
  await page.getByRole('button', { name: 'Stuur me een link' }).click();
  await page.getByText(`Als ${email} een account heeft, krijg je een mail met een link.`).waitFor();
  await change('settings/emails', { own: { booleanValue: false } });
  const answer = await fetch(`http://${LOCAL.host}:${LOCAL.firestorePort}/v1/projects/${DEMO.projectId}/databases/(default)/documents/emails`, { headers: { Authorization: 'Bearer owner' } });
  const { documents = [] } = (await answer.json()) as { documents?: { fields: Record<string, { stringValue: string }> }[] };
  const asked = documents.map(({ fields }) => [fields.kind, fields.email, fields.language, fields.page].map((one) => one?.stringValue));
  assert.deepEqual(asked, [['password', email, 'nl', `${WEBSITE}/nl/account`]]);
  await page.context().close();
});

test('access ends at once, and a login for the admin never stays on the website', async () => {
  const page = await open(`${WEBSITE}/account`);
  await logInOnWebsite(page, VISITORS.mila.email);
  await page.getByRole('heading', { name: 'You’re logged in' }).waitFor();
  await change(`visitors/mila`, { blocked: { booleanValue: true }, audiences: { mapValue: {} } });
  await page.goto(`${WEBSITE}/club`);
  await page.getByRole('link', { name: 'You don’t have access' }).click();
  await page.getByText('Contact us.').waitFor();
  assert.equal(await page.getByText('Delete my account').count(), 0);
  await change(`visitors/mila`, { blocked: { booleanValue: false }, audiences: { mapValue: { fields: { members: { booleanValue: true } } } } });
  await page.getByRole('button', { name: 'Log out' }).click();

  await logInOnWebsite(page, PEOPLE.noor.email);
  await page.getByText('This login is for managing the website.').waitFor();
  await page.reload();
  await page.getByRole('heading', { name: 'Log in' }).waitFor();
  assert.equal(await page.evaluate(() => Object.keys(localStorage).some((key) => key.startsWith('firebase:authUser'))), false);
  await page.context().close();
});

test('another member in the same browser never sees what was loaded for the one before', async () => {
  const members = (...names: string[]) => ({ audiences: { mapValue: { fields: Object.fromEntries(names.map((name) => [name, { booleanValue: true }])) } } });
  const login = () => Object.entries(localStorage).find(([key]) => key.startsWith('firebase:authUser'))!;
  await change('visitors/sem', members('members'));
  const sem = await open(`${WEBSITE}/account`);
  await logInOnWebsite(sem, VISITORS.sem.email);
  await sem.getByRole('heading', { name: 'You’re logged in' }).waitFor();
  const [key, value] = await sem.evaluate(login);
  await sem.context().close();

  const page = await open(`${WEBSITE}/account`);
  await logInOnWebsite(page, VISITORS.mila.email);
  await page.getByRole('heading', { name: 'You’re logged in' }).waitFor();
  await page.goto(`${WEBSITE}/club`);
  await page.getByText('Please keep them between us.').waitFor();
  const other = await page.context().newPage();
  await other.goto(`${WEBSITE}/account`);
  // In one step, so without a moment in which nobody is logged in.
  const again = page.waitForRequest((request) => request.method() === 'POST' && request.url().startsWith(WEBSITE));
  await other.evaluate(([name, login]) => localStorage.setItem(name!, login!), [key, value]);
  await again;
  await page.getByText('Please keep them between us.').waitFor();
  await change('visitors/sem', members());
  await page.context().close();
});

test('a page that becomes members-only is gone after publishing, and its photo is for members too', async () => {
  const path = '/news/first-sunday-ride-of-the-year';
  assert.match(await htmlOf(path), /We leave from the shop at ten/);
  await change('settings/project', { plan: { stringValue: 'blaze' }, uploads: { booleanValue: true } });
  const page = await openAdmin();
  await page.getByRole('link', { name: 'News', exact: true }).first().click();
  await page.locator('a.row', { hasText: 'First Sunday ride' }).click();
  await page.getByRole('radiogroup', { name: 'Who sees this?' }).getByText('Only members').click();
  await page.getByRole('button', { name: 'Choose another' }).click();
  const dialog = page.getByRole('dialog');
  const asked = page.waitForEvent('filechooser');
  await dialog.getByRole('button', { name: 'Upload' }).click();
  await (await asked).setFiles({ name: 'map.png', mimeType: 'image/png', buffer: await page.screenshot() });
  await dialog.getByLabel('What is in the photo?', { exact: true }).fill('The secret route');
  await dialog.getByRole('button', { name: 'Add photo' }).click();
  await dialog.waitFor({ state: 'detached' });
  await publish(page);

  await soon(async () => {
    const gone = await get(path);
    assert.equal(gone.status, 404);
    // The address is in the answer, because that is what was asked for.
    for (const text of [await gone.text(), await htmlOf('/news'), await htmlOf('/sitemap.xml'), await htmlOf('/lampion/search/en')]) {
      assert.doesNotMatch(text.replaceAll(path, ''), /Sunday ride|secret route|shop at ten|media\/members/i);
    }
    assert.doesNotMatch(await htmlOf('/sitemap.xml'), /sunday/i);
  });
  await page.context().close();

  const visitor = await open(`${WEBSITE}/account?to=${path}`);
  await logInOnWebsite(visitor, VISITORS.mila.email);
  const photo = visitor.getByRole('img', { name: 'The secret route' });
  await visitor.waitForFunction(() => [...document.images].some((one) => one.alt === 'The secret route' && one.naturalWidth > 0));
  assert.match((await photo.getAttribute('src'))!, /^blob:/);
  await checkAccessibility(visitor, 'a photo for members');
  await visitor.context().close();
});
