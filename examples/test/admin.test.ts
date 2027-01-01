/** Uses the admin and the website the way people do, in a real browser. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { after, before, test } from 'node:test';
import { chromium, devices, type Browser, type BrowserContextOptions, type Page } from 'playwright';
import { LOCAL } from '../local.ts';
import { PASSWORD, PEOPLE } from '../seed.ts';
import { start } from '../start.ts';

const ADMIN = `http://localhost:${LOCAL.adminPort}`;
const WEBSITE = `http://localhost:${LOCAL.websitePort}`;
const axe = readFileSync(new URL(import.meta.resolve('axe-core/axe.min.js')), 'utf8');

let browser: Browser;
let stop: () => Promise<void>;
before(async () => {
  stop = await start();
  // CHROMIUM is for computers that already have a browser to test with.
  const installed = process.env.CHROMIUM;
  browser = await chromium.launch(installed ? { executablePath: installed } : {});
});
after(async () => {
  await browser?.close();
  await stop?.();
});

async function open(options: BrowserContextOptions = {}): Promise<Page> {
  const context = await browser.newContext({ locale: 'en-GB', ...options });
  context.setDefaultTimeout(15_000);
  const page = await context.newPage();
  page.on('pageerror', (error) => assert.fail(error));
  await page.goto(ADMIN);
  return page;
}
async function logIn(page: Page, email: string, password = PASSWORD): Promise<void> {
  await page.getByLabel('Email address').fill(email);
  await page.getByLabel('Password').fill(password);
  await page.getByRole('button', { name: 'Log in' }).click();
}
const heading = (page: Page, name: string) => page.getByRole('heading', { level: 1, name, exact: true }).waitFor();
const openPage = (page: Page, name: string) => page.locator('a.row', { hasText: name }).click();

/** Automatic checks find only a part of all problems. They don't replace trying a screen reader. */
async function checkAccessibility(page: Page): Promise<void> {
  await page.evaluate(axe);
  // What stays in view while you scroll can cover half a button, and that depends on where the page is.
  const still = await page.addStyleTag({ content: '.bar, .bar2, .tabs, .pub { position: static !important; }' });
  const problems = await page.evaluate(async () => {
    const { axe: checker } = globalThis as unknown as { axe: typeof import('axe-core') };
    const tags = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'];
    // React Aria's own list of things to read out. It may still name a button that is already gone.
    const { violations } = await checker.run({ exclude: '[data-live-announcer]' }, { runOnly: tags });
    return violations.map(({ id, nodes }) => `${id}: ${nodes.map(({ html }) => html).join(' ')}`);
  });
  await still.evaluate((style) => (style as HTMLStyleElement).remove());
  assert.deepEqual(problems, []);
  const tooWide = await page.evaluate(() => document.documentElement.scrollWidth > innerWidth);
  assert.equal(tooWide, false, 'The page is wider than the screen.');
}

test('a stranger stays outside', async () => {
  const page = await open();
  await heading(page, 'Log in');
  await checkAccessibility(page);
  await logIn(page, PEOPLE.noor.email, 'wrong');
  const refused = page.getByText('You can’t log in with this email address and password.');
  await refused.waitFor();

  // A login that is switched off sounds the same. Otherwise a stranger learns that it exists.
  await page.route('**/accounts:signInWithPassword*', (route) =>
    route.fulfill({ status: 400, json: { error: { code: 400, message: 'USER_DISABLED' } } }),
  );
  await page.reload();
  await logIn(page, PEOPLE.noor.email);
  await refused.waitFor();
  await page.context().close();
});

test('everyone chooses their own language, on every computer', async () => {
  const page = await open({ locale: 'nl-BE' });
  await heading(page, 'Inloggen');
  assert.equal(await page.evaluate(() => document.documentElement.lang), 'nl-BE');
  await checkAccessibility(page);
  await page.getByLabel('Taal').selectOption('en');
  await heading(page, 'Log in');
  await logIn(page, PEOPLE.daan.email);
  await heading(page, 'Pages');
  await page.getByLabel('Language').selectOption('nl');
  await heading(page, 'Pagina’s');
  await page.getByText('Op je website').first().waitFor();
  await checkAccessibility(page);
  await page.context().close();

  // Another computer, set to English.
  const other = await open();
  await logIn(other, PEOPLE.daan.email);
  await heading(other, 'Pagina’s');
  await other.setViewportSize({ width: 360, height: 700 });
  await openPage(other, 'Contact');
  await heading(other, 'Contact');
  await checkAccessibility(other);
  // On a phone the choice is in the menu. Back to English for the other tests.
  await other.goto(`${ADMIN}/#/menu`);
  await heading(other, 'Menu');
  await checkAccessibility(other);
  const saved = other.getByRole('main').getByLabel('Taal');
  await saved.selectOption('en');
  await heading(other, 'Menu');
  await other.getByRole('button', { name: 'Log out' }).waitFor();
  await other.waitForTimeout(500); // Firebase saves it in the background.
  await other.context().close();
});

test('another website can not show the admin inside itself', async () => {
  const headers = (await fetch(ADMIN)).headers;
  assert.match(headers.get('content-security-policy') ?? '', /frame-ancestors 'none'/);
  assert.equal(headers.get('x-frame-options'), 'DENY');

  // Also when the developer forgot the headers.
  const context = await browser.newContext();
  const page = await context.newPage();
  await page.route(`${ADMIN}/`, async (route) => {
    const answer = await route.fetch();
    await route.fulfill({ response: answer, headers: { 'content-type': 'text/html' } });
  });
  await page.goto(`${WEBSITE}/contact`);
  await page.evaluate((address) => {
    const frame = document.createElement('iframe');
    frame.src = address;
    document.body.replaceChildren(frame);
  }, `${ADMIN}/`);
  const inside = page.frameLocator('iframe');
  await inside.getByText('only works in its own window').waitFor();
  assert.equal(await inside.getByRole('link', { name: 'Open in its own window' }).getAttribute('target'), '_blank');
  assert.equal(await inside.getByLabel('Password').count(), 0);
  await context.close();
});

const { defaultBrowserType: _, ...PHONE } = devices['iPhone 13']!;
for (const [name, options] of [['computer', {}], ['phone', PHONE]] as const) {
  test(`on a ${name}: change a page, check it, publish it, see it on the website`, async () => {
    const page = await open(options);
    await logIn(page, PEOPLE.noor.email);
    await heading(page, 'Pages');
    await page.getByText('On your website').nth(3).waitFor();
    await checkAccessibility(page);

    await openPage(page, 'Contact');
    await heading(page, 'Contact');
    const phone = `555 01${name.length}9`;
    await page.getByLabel('Phone number', { exact: true }).fill(phone);
    await page.getByLabel('Saturday, closes at').selectOption('09:00');
    // Open past midnight is fine.
    await page.getByLabel('Friday, closes at').selectOption('01:00');
    await page.getByText('next day').waitFor();
    assert.equal(await page.getByLabel('Friday, closes at').getAttribute('aria-invalid'), 'false');
    assert.equal(await page.getByLabel('Saturday, closes at').getAttribute('aria-invalid'), 'true');
    // Only a country isn't an address yet, but the choice stays.
    const street = page.getByLabel('Street and number');
    await street.fill('');
    await page.getByLabel('City').fill('');
    await page.getByLabel('Country').selectOption('Belgium');
    assert.equal(await page.getByLabel('Country').inputValue(), 'BE');
    await street.fill(`Kade ${name.length}`);
    await page.getByLabel('Postal code').fill('9000');
    await page.getByText('3 changes not published').first().waitFor();
    await page.getByText('Saved', { exact: true }).waitFor();
    await checkAccessibility(page);

    // A mistake stops publishing, and the link goes to the right place.
    await page.getByRole('link', { name: 'Check and publish' }).click();
    await heading(page, 'Check your changes to Contact');
    assert.equal(await page.getByRole('button', { name: 'Publish' }).count(), 0);
    await checkAccessibility(page);
    await page.getByRole('link', { name: 'City is empty.' }).click();
    await page.locator('#part-fields-address').getByText('City is empty.').waitFor();
    assert.equal(await page.getByLabel('City').getAttribute('aria-invalid'), 'true');
    await page.getByLabel('City').fill('Gent');
    await page.getByRole('link', { name: 'Check and publish' }).click();
    await page.getByRole('link', { name: 'Saturday closes before it opens.' }).click();
    await page.locator('#part-fields-hours').getByText('Saturday closes before it opens.').waitFor();
    await page.getByLabel('Saturday, closes at').selectOption(name === 'phone' ? '15:00' : '14:00');

    await page.getByRole('link', { name: 'Check and publish' }).click();
    await page.getByRole('button', { name: 'Publish' }).click();
    await page.getByRole('heading', { name: 'Contact is published' }).waitFor();
    await checkAccessibility(page);

    await page.goto(`${WEBSITE}/contact`);
    await page.getByRole('link', { name: phone }).waitFor();
    await page.getByText(`Kade ${name.length}\n9000 Gent\nBelgium`).waitFor();
    const data = JSON.parse((await page.locator('script[type="application/ld+json"]').textContent()) ?? '');
    assert.deepEqual([data['@type'], data.name, data.address.addressCountry], ['LocalBusiness', 'Kade Cycles', 'BE']);
    await checkAccessibility(page);
    await page.context().close();
  });
}

test('rows: add, remove, put back and undo, with the keyboard', async () => {
  const page = await open();
  await logIn(page, PEOPLE.daan.email);
  await openPage(page, 'Repairs');
  const names = page.getByLabel(/^Repair, row/);
  const focused = () => page.evaluate(() => document.activeElement?.getAttribute('aria-label') ?? document.activeElement?.textContent);

  await page.getByRole('button', { name: 'Remove Adjust brakes' }).press('Enter');
  await page.getByText('Adjust brakes removed').waitFor();
  assert.equal(await names.count(), 3);
  await page.waitForFunction(() => document.activeElement?.textContent?.startsWith('Put back'));
  await page.keyboard.press('Enter');
  await page.waitForFunction(() => document.activeElement?.getAttribute('aria-label') === 'Repair, row 2');
  assert.equal(await names.nth(1).inputValue(), 'Adjust brakes');

  await page.getByRole('button', { name: 'Add a price' }).press('Enter');
  await page.waitForFunction(() => document.activeElement?.getAttribute('aria-label') === 'Repair, row 5');
  await page.keyboard.type('New bell');
  await page.keyboard.press('Tab');
  assert.equal(await focused(), 'Price, row 5');
  await page.keyboard.type('€9');
  await page.getByText('Saved', { exact: true }).waitFor();
  await page.goto(`${ADMIN}/#/pages/repairs/check`);
  await page.getByText('New: New bell: €9').waitFor();
  await page.getByRole('button', { name: 'Undo changes to Price list' }).click();
  await heading(page, 'Nothing to publish');
  await page.context().close();
});

test('a long text with a heading, a list, a link, a quote and a button', async () => {
  const page = await open();
  await logIn(page, PEOPLE.noor.email);
  await openPage(page, 'About us');
  await heading(page, 'About us');
  const text = page.getByRole('textbox', { name: 'Text' });
  await text.getByText('What we care about').waitFor();
  await checkAccessibility(page);

  await text.click();
  await page.keyboard.press('ControlOrMeta+A');
  await page.keyboard.type('Hello there');
  await page.getByLabel('Kind of text').selectOption('Heading');
  await page.keyboard.press('Enter');
  await page.keyboard.type('We are ');
  await page.getByRole('button', { name: 'Bold' }).click();
  await page.keyboard.type('open');
  await page.keyboard.press('Enter');
  await page.getByRole('button', { name: 'Bold' }).click();
  await page.getByRole('button', { name: 'List', exact: true }).click();
  await page.keyboard.type('Repairs');
  await page.keyboard.press('Enter');
  await page.keyboard.type('Prices');
  await page.keyboard.press('Shift+Home');
  await page.getByRole('button', { name: 'Link', exact: true }).click();
  await page.getByRole('dialog').getByLabel('Link', { exact: true }).fill('kadecycles.example/prices');
  await checkAccessibility(page);
  await page.getByRole('button', { name: 'Save link' }).click();
  await text.getByRole('link', { name: 'Prices' }).waitFor();
  // Pasted HTML keeps its look, and loses what we don't allow.
  await page.keyboard.press('End');
  await page.keyboard.press('Enter');
  await text.evaluate((element) => {
    const data = new DataTransfer();
    data.setData('text/html', '<p><b>From Word</b> <a href="javascript:alert(1)">bad</a><img src="x" onerror="alert(1)"></p><p class="MsoListParagraph"><span style="mso-list:Ignore">1.</span>First</p><p class="MsoListParagraph"><span style="mso-list:Ignore">2.</span>Second</p>');
    element.dispatchEvent(new ClipboardEvent('paste', { clipboardData: data, bubbles: true, cancelable: true }));
  });
  await text.getByText('Second').waitFor();
  assert.equal(await text.locator('img, [href^="javascript"]').count(), 0);

  await page.getByRole('button', { name: 'Move Quote, part 2 down' }).click();
  await page.getByText('Quote is now part 3 of 3').waitFor({ state: 'attached' });
  await page.getByRole('button', { name: 'Remove Quote, part 3' }).click();
  await page.getByRole('button', { name: 'Add a button' }).click();
  // The cursor goes to the new field a moment later.
  await page.locator('input:focus').waitFor();
  await page.keyboard.type('Call us');
  assert.equal(await page.getByLabel('Words on the button').last().inputValue(), 'Call us');
  await page.getByLabel('Link', { exact: true }).last().fill('tel:5550142');
  await page.getByText('Saved', { exact: true }).waitFor();
  await checkAccessibility(page);

  await page.getByRole('link', { name: 'Check and publish' }).click();
  await page.getByRole('button', { name: 'Publish' }).waitFor();
  await checkAccessibility(page);
  await page.getByRole('button', { name: 'Publish' }).click();
  await page.getByRole('heading', { name: 'About us is published' }).waitFor();

  await page.goto(`${WEBSITE}/about`);
  await page.getByRole('heading', { level: 2, name: 'Hello there' }).waitFor();
  assert.deepEqual(await page.locator('article strong').allTextContents(), ['open', 'From Word']);
  assert.equal(await page.getByRole('link', { name: 'Prices', exact: true }).getAttribute('href'), 'https://kadecycles.example/prices');
  assert.deepEqual(await page.locator('article ol li').allTextContents(), ['First', 'Second']);
  assert.equal(await page.getByRole('link', { name: 'Call us' }).getAttribute('href'), 'tel:5550142');
  await checkAccessibility(page);
  await page.context().close();
});

test('a long text on a phone', async () => {
  const page = await open({ viewport: { width: 390, height: 700 }, hasTouch: true, isMobile: true, deviceScaleFactor: 1 });
  await logIn(page, PEOPLE.daan.email);
  await openPage(page, 'About us');
  const text = page.getByRole('textbox', { name: 'Text' });
  await text.tap();
  await page.keyboard.press('ControlOrMeta+End');
  // Twice, because the second one ends a list.
  await page.keyboard.press('Enter');
  await page.keyboard.press('Enter');
  await page.keyboard.type('One');
  await page.getByRole('button', { name: 'Numbered list' }).tap();
  await text.locator('ol li', { hasText: 'One' }).waitFor();
  await page.keyboard.press('Enter');
  await page.keyboard.press('Enter');
  await page.keyboard.type('After the list');
  await text.locator(':scope > p', { hasText: 'After the list' }).waitFor();
  await page.getByText('Saved', { exact: true }).waitFor();
  await checkAccessibility(page);
  // An undo of the whole text also reaches the editor.
  await page.getByRole('button', { name: 'Undo changes to Text' }).tap();
  await text.getByText('After the list').waitFor({ state: 'detached' });
  await page.context().close();
});

for (const [name, options] of [['computer', {}], ['phone', PHONE]] as const) {
  test(`on a ${name}: write a news post, publish it, take it off, delete it and put it back`, async () => {
    const page = await open(options);
    await logIn(page, PEOPLE.noor.email);
    await heading(page, 'Pages');
    if (name === 'phone') await page.getByRole('link', { name: 'Menu' }).click();
    await page.getByRole('link', { name: 'News', exact: true }).click();
    await heading(page, 'News');
    // The newest first, the way visitors see it.
    await page.getByText('First Sunday ride of the year').waitFor();
    await checkAccessibility(page);

    await page.getByRole('link', { name: 'New post' }).click();
    await heading(page, 'New post');
    await checkAccessibility(page);
    const title = `Éclairs for the ${name}`;
    await page.getByLabel('Title', { exact: true }).fill(title);
    await heading(page, title);
    await page.getByRole('link', { name: 'Check and publish' }).click();
    await page.getByRole('link', { name: 'Text is empty.' }).waitFor();
    assert.equal(await page.getByRole('button', { name: 'Publish' }).count(), 0);
    await page.getByRole('link', { name: 'Date is empty.' }).click();
    await page.getByRole('button', { name: 'Today' }).click();
    await page.getByLabel('Topic').selectOption('Workshop');
    await page.getByRole('textbox', { name: 'Text' }).click();
    await page.keyboard.type('Come and taste them.');
    await page.getByText('In Google', { exact: true }).click();
    const address = page.getByLabel('Address', { exact: true });
    assert.equal(await address.inputValue(), `eclairs-for-the-${name}`);
    await address.fill('winter-check-for-twenty-euros');
    await page.getByRole('textbox', { name: 'Description in Google' }).fill('Something sweet in the shop.');
    await page.getByText('is already used').waitFor();
    await address.fill(`eclairs-${name}`);
    await page.getByText('Saved', { exact: true }).waitFor();
    await checkAccessibility(page);

    await page.getByRole('link', { name: 'Preview' }).click();
    await page.frameLocator('iframe').getByRole('heading', { level: 1, name: title }).waitFor();
    await page.getByRole('link', { name: 'Check and publish' }).click();
    await page.getByRole('button', { name: 'Publish' }).waitFor();
    await checkAccessibility(page);
    await page.getByRole('button', { name: 'Publish' }).click();
    await page.getByRole('heading', { name: `${title} is published` }).waitFor();
    await heading(page, 'News');
    await checkAccessibility(page);

    const visitor = await page.context().newPage();
    await visitor.goto(`${WEBSITE}/news`);
    await visitor.getByRole('link', { name: title }).click();
    await visitor.getByRole('heading', { level: 1, name: title }).waitFor();
    await visitor.getByText('Come and taste them.').waitFor();
    assert.equal(new URL(visitor.url()).pathname, `/news/eclairs-${name}`);
    await checkAccessibility(visitor);

    await openPage(page, title);
    await page.getByRole('button', { name: 'Take off website' }).click();
    const question = page.getByRole('alertdialog');
    await question.waitFor();
    await checkAccessibility(page);
    await question.getByRole('button', { name: 'Take off website' }).click();
    await page.getByRole('heading', { name: `${title} is off your website` }).waitFor();
    await visitor.reload();
    await visitor.getByText('This page isn’t on the website').waitFor();

    await openPage(page, title);
    await page.getByRole('button', { name: 'Delete' }).click();
    await page.getByRole('heading', { name: `${title} is in the bin` }).waitFor();
    await page.getByText('Bin (1)').click();
    await checkAccessibility(page);
    await page.getByRole('button', { name: 'Put back' }).click();
    await page.getByRole('heading', { name: `${title} is back in the list` }).waitFor();
    await page.locator('a.row', { hasText: title }).waitFor();
    await page.context().close();
  });
}

test('bikes: an order by hand with the keyboard, and a price', async () => {
  const page = await open();
  await logIn(page, PEOPLE.daan.email);
  await page.getByRole('link', { name: 'Bikes for sale', exact: true }).first().click();
  await heading(page, 'Bikes for sale');
  await page.getByRole('button', { name: 'Move City bike, blue up' }).press('Enter');
  await page.getByText('City bike, blue is now number 1 of 3').waitFor({ state: 'attached' });
  // At the top, so the other button takes over.
  await page.waitForFunction(() => document.activeElement?.getAttribute('aria-label') === 'Move City bike, blue down');
  await checkAccessibility(page);
  const visitor = await page.context().newPage();
  const shown = async () => {
    await visitor.goto(`${WEBSITE}/bikes`);
    await visitor.getByRole('heading', { level: 2 }).first().waitFor();
    return visitor.getByRole('heading', { level: 2 }).allTextContents();
  };
  assert.deepEqual(await shown(), ['Touring bike, red', 'City bike, blue', 'Kids’ bike, 20 inch']);
  await page.getByRole('button', { name: 'Publish order' }).click();
  await page.getByText('New order not published').waitFor({ state: 'detached' });
  assert.deepEqual(await shown(), ['City bike, blue', 'Touring bike, red', 'Kids’ bike, 20 inch']);

  await openPage(page, 'City bike, blue');
  const price = page.getByLabel('Price', { exact: true });
  assert.equal(await price.inputValue(), '€245.00');
  await price.fill('199.50');
  await price.press('Tab');
  await page.getByText('Saved', { exact: true }).waitFor();
  await checkAccessibility(page);
  await page.getByRole('link', { name: 'Check and publish' }).click();
  await page.locator('mark', { hasText: '€199.50' }).waitFor();
  await page.getByRole('button', { name: 'Publish' }).click();
  await page.getByRole('heading', { name: 'City bike, blue is published' }).waitFor();
  await visitor.reload();
  await visitor.getByText('€199.50').waitFor();
  await page.context().close();
});

test('without a connection nothing is lost', async () => {
  const page = await open();
  await logIn(page, PEOPLE.noor.email);
  await openPage(page, 'Home page');
  await page.getByLabel('Heading', { exact: true }).waitFor();
  await page.context().setOffline(true);
  await page.getByLabel('Heading', { exact: true }).fill('Written in a tunnel');
  await page.getByText('No connection. Not saved yet').first().waitFor();
  await page.context().setOffline(false);
  await page.getByText('Saved', { exact: true }).waitFor();
  await page.reload();
  await page.getByLabel('Heading', { exact: true }).waitFor();
  assert.equal(await page.getByLabel('Heading', { exact: true }).inputValue(), 'Written in a tunnel');
  await page.context().close();
});

test('preview, history and putting an old version back', async () => {
  const page = await open();
  await logIn(page, PEOPLE.noor.email);
  await openPage(page, 'Home page');
  const field = page.getByLabel('Heading', { exact: true });
  await field.waitFor();
  const old = 'Bring it in by ten, ride it home by five';
  await field.fill('Closed this week');
  await page.getByRole('link', { name: 'Preview' }).click();
  await heading(page, 'Preview');
  const website = page.frameLocator('iframe');
  await website.getByRole('heading', { level: 1, name: 'Closed this week' }).waitFor();
  await checkAccessibility(page);

  // Visitors don't see it, and neither does a website that puts this one in a frame.
  const visitor = await page.context().newPage();
  await visitor.goto(WEBSITE);
  await visitor.getByRole('heading', { level: 1, name: old }).waitFor();
  await visitor.goto(`${WEBSITE}/contact`);
  await visitor.evaluate((address) => {
    const frame = document.createElement('iframe');
    addEventListener('message', () =>
      frame.contentWindow?.postMessage({ kind: 'lampion:preview', id: 'home', data: { title: 'Hacked' } }, '*'),
    );
    frame.src = address;
    frame.onload = () => frame.contentWindow?.postMessage({ kind: 'lampion:preview', id: 'home', data: {} }, '*');
    document.body.replaceChildren(frame);
  }, WEBSITE);
  await visitor.frameLocator('iframe').getByRole('heading', { level: 1, name: old }).waitFor();

  await page.getByRole('link', { name: 'Check and publish' }).click();
  await page.getByRole('button', { name: 'Publish' }).click();
  await page.getByRole('button', { name: 'Put the old version back' }).click();
  await page.getByRole('heading', { name: 'The old version of Home page is back' }).waitFor();
  await visitor.goto(WEBSITE);
  await visitor.getByRole('heading', { level: 1, name: old }).waitFor();

  await page.getByRole('link', { name: 'History', exact: true }).click();
  await heading(page, 'History');
  await page.getByText('First version').waitFor();
  assert.equal(await page.getByRole('link', { name: /^View version of/ }).count(), 3);
  await page.getByText('Heading · You').first().waitFor();
  await checkAccessibility(page);
  await page.getByRole('link', { name: /^View version of/ }).nth(1).click();
  await website.getByRole('heading', { level: 1, name: 'Closed this week' }).waitFor();
  await page.getByRole('link', { name: 'Back to history' }).click();

  // With unpublished changes, it asks first.
  await page.goto(`${ADMIN}/#/pages/home`);
  await field.fill('Half an idea');
  await page.getByRole('link', { name: 'History', exact: true }).click();
  await page.getByRole('button', { name: /^Use this version/ }).first().click();
  const question = page.getByRole('alertdialog', { name: 'Replace your changes?' });
  await question.waitFor();
  await checkAccessibility(page);
  await question.getByRole('button', { name: 'Replace' }).click();
  await heading(page, 'Check your changes to Home page');
  await page.getByText('Closed this week').waitFor();
  await page.context().close();
});

test('two people change the same text: each version is shown, and someone chooses', async () => {
  const people = [await open(), await open()];
  for (const [i, page] of people.entries()) {
    await logIn(page, i === 0 ? PEOPLE.noor.email : PEOPLE.daan.email);
    await openPage(page, 'News page');
  }
  const field = (page: Page) => page.getByLabel('Heading', { exact: true });
  await Promise.all(people.map((page) => field(page).waitFor()));
  await Promise.all(people.map((page, i) => field(page).fill(`News ${i}`)));
  const late = await Promise.any(
    people.map(async (page) => {
      await page.getByText('Someone else changed this too.').waitFor();
      return page;
    }),
  );
  await checkAccessibility(late);
  await late.getByRole('link', { name: 'Check and publish' }).click();
  assert.equal(await late.getByRole('button', { name: 'Publish' }).count(), 0);
  await late.getByRole('link', { name: 'Someone else changed Heading too.' }).click();
  await late.getByRole('button', { name: 'Use theirs' }).click();
  await late.getByText('Saved', { exact: true }).waitFor();
  assert.equal(await field(people[0]!).inputValue(), await field(people[1]!).inputValue());
  await Promise.all(people.map((page) => page.context().close()));
});

for (const [name, options] of [['computer', {}], ['phone', PHONE]] as const) {
  test(`on a ${name}: translate a page and publish one language`, async () => {
    const page = await open(options);
    await logIn(page, PEOPLE.noor.email);
    const title = name === 'phone' ? 'Alles over ons' : 'Over ons';
    await openPage(page, 'About us');
    const languages = page.getByRole('navigation', { name: 'Languages of this page' });
    await languages.getByRole('link', { name: 'Dutch' }).click();
    await heading(page, 'About us in Dutch');
    await checkAccessibility(page);

    await page.getByRole('textbox', { name: 'Title', exact: true }).fill(title);
    await page.getByRole('textbox', { name: 'Heading', exact: true }).fill(`${title}: twee broers`);
    await page.getByText('Saved', { exact: true }).waitFor();
    await page.goto(`${ADMIN}/#/pages/about/preview/nl`);
    const website = page.frameLocator('iframe');
    await website.getByRole('heading', { level: 1, name: `${title}: twee broers` }).waitFor();

    // Also something in English, to leave for later.
    await page.goto(`${ADMIN}/#/pages/about`);
    await page.getByLabel('Heading', { exact: true }).fill(`Not ready ${name}`);
    await page.getByRole('link', { name: 'Check and publish' }).click();
    await page.getByRole('group', { name: 'Publish in' }).getByText('English').click();
    await page.getByText('Visitors see English where the translation is missing').waitFor();
    await checkAccessibility(page);
    await page.getByRole('button', { name: 'Publish' }).click();
    await page.getByRole('heading', { name: 'About us is published' }).waitFor();
    await checkAccessibility(page);

    await page.goto(`${WEBSITE}/nl/about`);
    await heading(page, `${title}: twee broers`);
    assert.equal(await page.evaluate(() => document.documentElement.lang), 'nl');
    await checkAccessibility(page);
    await page.getByRole('navigation', { name: 'Talen' }).getByRole('link', { name: 'English' }).click();
    await page.getByRole('heading', { level: 1 }).waitFor();
    assert.notEqual(await page.getByRole('heading', { level: 1 }).textContent(), `Not ready ${name}`);
    await page.context().close();
  });
}

test('logging out closes the admin', async () => {
  const page = await open();
  await logIn(page, PEOPLE.daan.email);
  await heading(page, 'Pages');
  await page.getByRole('button', { name: 'Log out' }).click();
  await heading(page, 'Log in');
  await page.reload();
  await heading(page, 'Log in');
  await page.context().close();
});
