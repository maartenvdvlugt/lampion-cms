/** Uses the admin and the website the way people do, in a real browser. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { after, before, test } from 'node:test';
import { chromium, devices, type Browser, type BrowserContextOptions, type Page } from 'playwright';
import { VERSION } from '../../packages/core/src/version.ts';
import { DEMO, LOCAL } from '../local.ts';
import { PASSWORD, PEOPLE, VISITORS } from '../seed.ts';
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

async function open(options: BrowserContextOptions = {}, updates: object = { latest: VERSION, security: '0.0.0' }): Promise<Page> {
  const context = await browser.newContext({ locale: 'en-GB', ...options });
  context.setDefaultTimeout(15_000);
  // Never the real one: a test has to work without internet, and for every version.
  await context.route('https://docs.lampion.dev/**', (route) => route.fulfill({ json: updates, headers: { 'access-control-allow-origin': '*' } }));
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

test('a visitor sends a message in their own language', async () => {
  const page = await open();
  await page.goto(`${WEBSITE}/nl/contact`);
  const send = page.getByRole('button', { name: 'Versturen' });
  await send.click();
  assert.equal(await page.evaluate(() => document.activeElement?.getAttribute('name')), 'name');
  await page.getByLabel('Je naam').fill('Ann <script>alert(1)</script>');
  await page.getByLabel('Je e-mailadres').fill('ann@example.com');
  await page.getByLabel('Waar gaat het over?').selectOption('Een reparatie');
  await page.getByRole('group', { name: 'Wanneer kun je langskomen?' }).getByLabel('Op zaterdag').check();
  await page.getByLabel('Je bericht').fill('Mijn rem piept.\nKan het deze week?');
  await checkAccessibility(page);
  await send.click();
  await page.getByText('Bedankt. We antwoorden binnen twee dagen.').waitFor();
  await page.context().close();
});

test('an editor reads messages and deletes one, and an owner switches forms off', async () => {
  const visitor = await open();
  const write = async (name: string) => {
    await visitor.goto(`${WEBSITE}/contact`);
    await visitor.getByLabel('Your name').fill(name);
    await visitor.getByLabel('Your email address').fill('bo@example.com');
    for (const day of ['On a weekday', 'On Saturday']) await visitor.getByLabel(day).check();
    await visitor.getByLabel('Your message').fill('Hello <b>there</b>');
    await visitor.getByRole('button', { name: 'Send' }).click();
  };
  const page = await open(PHONE);
  await logIn(page, PEOPLE.daan.email);
  await heading(page, 'Pages');
  await write('Bo <img src=x onerror=alert(1)>');
  await visitor.getByText('Thank you. We answer within two days.').waitFor();
  const link = page.getByRole('link', { name: /^Messages/ });
  await link.click();
  await heading(page, 'Messages');
  const bo = page.getByRole('listitem').filter({ hasText: 'Bo <img src=x onerror=alert(1)>' });
  await bo.getByText('New:').waitFor();
  const unread = async () => Number(/(\d+) new message/.exec((await link.textContent()) ?? '')?.[1] ?? 0);
  const before = await unread();
  assert.ok(before > 0);
  await bo.locator('summary').click();
  await bo.getByText('Hello <b>there</b>').waitFor();
  await bo.getByText('On a weekday, On Saturday').waitFor();
  await bo.getByText('New:').waitFor({ state: 'detached' });
  assert.equal(await unread(), before - 1);
  assert.equal(await bo.getByRole('link', { name: 'Reply by email' }).getAttribute('href'), 'mailto:bo%40example.com?subject=Kade%20Cycles');
  await checkAccessibility(page);

  await bo.getByRole('button', { name: 'Delete' }).click();
  const question = page.getByRole('alertdialog');
  await question.getByText('Delete 1 message for good?').waitFor();
  await question.getByRole('button', { name: 'Delete for good' }).click();
  await page.getByText('1 message deleted').waitFor();
  await bo.waitFor({ state: 'detached' });

  const named = (name: string) => page.locator('.mail b', { hasText: name });
  // Many at once, such as after a flood of spam.
  for (const name of ['Spam one', 'Spam two']) {
    await write(name);
    await named(name).waitFor();
  }
  await page.getByRole('button', { name: 'Select' }).click();
  for (const name of ['Spam one', 'Spam two']) await named(name).click();
  await checkAccessibility(page);
  await page.getByRole('button', { name: 'Delete (2)' }).click();
  await question.getByRole('button', { name: 'Delete for good' }).click();
  await page.getByText('2 messages deleted').waitFor();
  assert.equal(await page.getByText('Spam').count(), 0);

  const owner = await open();
  await logIn(owner, PEOPLE.noor.email);
  await owner.getByRole('link', { name: 'Settings' }).click();
  await heading(owner, 'Settings');
  await owner.getByLabel('Keep messages', { exact: true }).selectOption('30 days');
  await checkAccessibility(owner);
  await owner.getByRole('alertdialog').getByRole('button', { name: 'Delete older messages' }).click();
  await owner.getByText('Saved', { exact: true }).waitFor();
  const isOpen = owner.getByText('Visitors can send messages');
  await isOpen.click();
  await page.getByText('Forms are off.').waitFor();
  await page.getByText('Deleted after 30 days.').waitFor();
  await write('Too late');
  await visitor.getByRole('alert').getByText('Your message wasn’t sent.').waitFor();
  await owner.getByRole('link', { name: /^Messages/ }).click();
  await heading(owner, 'Messages');
  await checkAccessibility(owner);
  await owner.getByRole('main').getByRole('link', { name: 'Settings' }).click();
  await isOpen.click();
  await owner.getByText('Saved', { exact: true }).waitFor();
  await Promise.all([page, visitor, owner].map((one) => one.context().close()));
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
    await page.locator('.goog b', { hasText: `${title} | Kade Cycles` }).waitFor();
    await page.getByRole('textbox', { name: 'Title in Google' }).fill('Free éclairs');
    await page.locator('.goog b', { hasText: /^Free éclairs$/ }).waitFor();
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
    await openPage(page, title);
    await page.getByRole('button', { name: 'Delete' }).click();
    await page.getByText('Bin (1)').click();
    await page.getByRole('button', { name: `Delete ${title} for good` }).click();
    await question.waitFor();
    await checkAccessibility(page);
    await question.getByRole('button', { name: 'Delete for good' }).click();
    await page.getByText(`${title} is gone for good`).waitFor();
    await page.getByText('Bin (1)').waitFor({ state: 'detached' });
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
  await page.getByRole('group', { name: 'Comes with' }).getByText('Basket').click();
  await price.fill('199.50');
  await price.press('Tab');
  await page.getByText('Saved', { exact: true }).waitFor();
  await checkAccessibility(page);
  await page.getByRole('link', { name: 'Check and publish' }).click();
  await page.locator('mark', { hasText: '€199.50' }).waitFor();
  await page.getByText('Lights, Lock, Basket').waitFor();
  await page.getByRole('button', { name: 'Publish' }).click();
  await page.getByRole('heading', { name: 'City bike, blue is published' }).waitFor();
  await visitor.reload();
  await visitor.getByText('€199.50').waitFor();
  await visitor.getByRole('link', { name: 'City bike, blue' }).click();
  await visitor.getByRole('listitem').filter({ hasText: 'Basket' }).waitFor();
  await page.context().close();
});

test('related items: choose, order and remove them, and visitors only see what is on the website', async () => {
  const page = await open(PHONE);
  await logIn(page, PEOPLE.daan.email);
  await heading(page, 'Pages');
  await page.goto(`${ADMIN}/#/lists/news/sunday-ride`);
  const field = page.getByRole('group', { name: 'Read more' });
  const names = () => field.locator('.name').allTextContents();
  await field.getByText('A new face in the workshop').waitFor();
  assert.deepEqual(await names(), ['Repairs', 'Winter check for twenty euros', 'A new face in the workshop']);
  // Only the last one isn't online.
  assert.equal(await field.getByText('Not on your website').count(), 1);
  await checkAccessibility(page);

  await field.getByRole('button', { name: 'Move Winter check for twenty euros up' }).press('Enter');
  await page.waitForFunction(() => document.activeElement?.getAttribute('aria-label') === 'Move Winter check for twenty euros down');
  await field.getByRole('button', { name: 'Remove A new face in the workshop' }).press('Enter');
  await page.waitForFunction(() => document.activeElement?.textContent === 'Choose');
  await page.keyboard.press('Enter');
  const dialog = page.getByRole('dialog', { name: 'Read more' });
  await dialog.getByText('Touring bike, red').click();
  await dialog.getByText('You can choose 3.').waitFor();
  await checkAccessibility(page);
  // An item can't point to itself.
  assert.equal(await dialog.getByText('First Sunday ride of the year').count(), 0);
  await dialog.getByRole('button', { name: 'Done' }).click();
  await dialog.waitFor({ state: 'detached' });
  assert.deepEqual(await names(), ['Winter check for twenty euros', 'Repairs', 'Touring bike, red']);

  const visitor = await page.context().newPage();
  const shown = async () => {
    await visitor.goto(`${WEBSITE}/news/first-sunday-ride-of-the-year`);
    await visitor.getByRole('heading', { name: 'Read more' }).waitFor();
    return visitor.locator('main > ul a').allTextContents();
  };
  assert.deepEqual(await shown(), ['Repairs', 'Winter check for twenty euros']);
  await page.getByText('Saved', { exact: true }).waitFor();
  await page.getByRole('link', { name: 'Check and publish' }).click();
  await page.getByText('A new face in the workshop').waitFor();
  await checkAccessibility(page);
  await page.getByRole('button', { name: 'Publish' }).click();
  await page.getByRole('heading', { name: 'First Sunday ride of the year is published' }).waitFor();
  assert.deepEqual(await shown(), ['Winter check for twenty euros', 'Repairs', 'Touring bike, red']);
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
    // A name or an address is the same in every language. The phone finds what the computer did.
    const same = page.getByRole('button', { name: 'Use the same as in English Description in Google' });
    if (name === 'computer') await same.click();
    await same.waitFor({ state: 'detached' });
    assert.match(await page.getByRole('textbox', { name: 'Description in Google' }).inputValue(), /^How two brothers/);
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

/** What Firebase would send by email. The test version keeps it instead. */
async function linkInEmailTo(email: string): Promise<string> {
  const from = `http://${LOCAL.host}:${LOCAL.authPort}/emulator/v1/projects/${DEMO.projectId}/oobCodes`;
  for (let i = 0; i < 50; i++) {
    const { oobCodes } = (await (await fetch(from)).json()) as { oobCodes: { email: string; oobLink: string }[] };
    const last = oobCodes.findLast((one) => one.email === email);
    if (last) return last.oobLink;
    await new Promise((done) => setTimeout(done, 100));
  }
  throw new Error(`No email to ${email}.`);
}

test('an owner invites someone, who joins on a phone. Later the owner changes and removes them', async () => {
  const owner = await open();
  await logIn(owner, PEOPLE.noor.email);
  await owner.getByRole('link', { name: 'People' }).click();
  await heading(owner, 'People');
  const team = owner.getByRole('list', { name: 'Team' });
  await team.getByRole('heading', { name: 'Daan' }).waitFor();
  // Nothing to press for yourself.
  assert.equal(await team.getByRole('listitem').filter({ hasText: 'Noor' }).getByRole('button', { name: /Make|Remove/ }).count(), 0);
  await checkAccessibility(owner);

  await owner.getByRole('button', { name: 'Invite someone' }).click();
  await owner.getByLabel('Email address').fill(PEOPLE.daan.email);
  await owner.getByRole('button', { name: 'Make invitation' }).click();
  await owner.getByText('Daan is already on the team.').waitFor();
  await checkAccessibility(owner);
  await owner.getByLabel('Email address').fill('Ilse@example.com');
  await owner.getByRole('button', { name: 'Make invitation' }).click();
  await owner.getByRole('heading', { name: 'Send this invitation to ilse@example.com' }).waitFor();
  await checkAccessibility(owner);
  const mail = new URL((await owner.getByRole('link', { name: 'Write an email' }).getAttribute('href'))!);
  const link = /http\S+/.exec(mail.searchParams.get('body')!)![0];

  // Someone else with the link gets nowhere.
  const other = await open();
  await other.goto(link);
  await heading(other, 'Join Kade Cycles');
  await other.getByLabel('Email address').fill('thief@example.com');
  await other.getByLabel('Choose a new password').fill('long enough now');
  await other.getByRole('button', { name: 'Next' }).click();
  await heading(other, 'Confirm your email address');
  await fetch(await linkInEmailTo('thief@example.com'));
  await other.getByRole('button', { name: 'I opened the link' }).click();
  await heading(other, 'This invitation doesn’t work');
  await checkAccessibility(other);
  await other.context().close();

  const page = await open(PHONE);
  await page.goto(link);
  await heading(page, 'Join Kade Cycles');
  assert.equal(await page.getByLabel('Email address').inputValue(), 'ilse@example.com');
  await checkAccessibility(page);
  await page.getByLabel('Choose a new password').fill('long enough now');
  await page.getByRole('button', { name: 'Next' }).click();
  await heading(page, 'Confirm your email address');
  await page.getByRole('button', { name: 'I opened the link' }).click();
  await page.getByText('isn’t confirmed yet').waitFor();
  await checkAccessibility(page);
  await fetch(await linkInEmailTo('ilse@example.com'));
  await page.getByRole('button', { name: 'I opened the link' }).click();
  await heading(page, 'Welcome');
  await page.getByText('as an editor').waitFor();
  await checkAccessibility(page);
  await page.getByLabel('Your name').fill('Ilse');
  await page.getByRole('button', { name: 'Start' }).click();
  await heading(page, 'Pages');
  // People is for owners only.
  await page.goto(`${ADMIN}/#/people`);
  await heading(page, 'Pages');

  const row = team.getByRole('listitem').filter({ hasText: 'Ilse' });
  await row.getByText('Editor', { exact: true }).waitFor();
  await row.getByRole('button', { name: 'Make owner' }).click();
  await checkAccessibility(owner);
  await owner.getByRole('alertdialog').getByRole('button', { name: 'Make owner' }).click();
  await row.getByText('Owner', { exact: true }).waitFor();
  await page.goto(`${ADMIN}/#/menu`);
  await page.getByRole('link', { name: 'People' }).click();
  await heading(page, 'People');
  await checkAccessibility(page);

  await row.getByRole('button', { name: 'Remove Ilse' }).click();
  await owner.getByRole('alertdialog').getByRole('button', { name: 'Remove' }).click();
  await owner.getByText('Ilse no longer has access').waitFor();
  await heading(page, 'No access');
  await page.goto(link);
  await heading(page, 'This invitation doesn’t work');
  await Promise.all([page, owner].map((one) => one.context().close()));
});

/** A photo the way a camera makes it: large, and with hidden information about where it was taken. */
async function cameraPhoto(page: Page): Promise<Buffer> {
  const drawn = await page.evaluate(() => {
    const canvas = Object.assign(document.createElement('canvas'), { width: 4000, height: 3000 });
    const paper = canvas.getContext('2d')!;
    paper.fillStyle = 'teal';
    paper.fillRect(0, 0, 4000, 3000);
    return canvas.toDataURL('image/jpeg').split(',')[1]!;
  });
  const photo = Buffer.from(drawn, 'base64');
  const hidden = Buffer.from(`Exif\0\0${SECRET}`);
  const size = hidden.length + 2;
  return Buffer.concat([photo.subarray(0, 2), Buffer.from([0xff, 0xe1, size >> 8, size & 255]), hidden, photo.subarray(2)]);
}
const SECRET = 'taken at Keizersgracht 1';

async function choose(page: Page, button: string, file: { name: string; mimeType: string; buffer: Buffer }): Promise<void> {
  const asked = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: button, exact: true }).click();
  await (await asked).setFiles(file);
}

test('on the free plan an editor chooses a photo that comes with the website', async () => {
  const page = await open();
  await logIn(page, PEOPLE.daan.email);
  await page.getByRole('link', { name: 'Media' }).click();
  await heading(page, 'Media');
  await page.getByText('ask an owner to switch on uploading').waitFor();
  await checkAccessibility(page);
  await page.getByRole('button', { name: /^The front of our shop/ }).click();
  const large = page.getByRole('dialog', { name: 'Photo' });
  await large.getByRole('img', { name: 'The front of our shop with a bike outside' }).waitFor();
  await large.getByText('The person who made your website can change this photo.').waitFor();
  await checkAccessibility(page);
  await large.getByRole('button', { name: 'Close' }).click();
  // All of a wide logo is in sight, and not only its middle.
  await page.route('**/photos/shop.svg', (route) => route.fulfill({ contentType: 'image/svg+xml', body: '<svg xmlns="http://www.w3.org/2000/svg" width="195" height="30"/>' }));
  await page.reload();
  assert.equal(await page.locator('.tile', { hasText: 'The front of our shop' }).locator('img.whole').evaluate((image) => getComputedStyle(image).objectFit), 'contain');
  assert.equal(await page.locator('.tile img:not(.whole)').count(), 2);
  await page.unroute('**/photos/shop.svg');
  await page.goto(`${ADMIN}/#/settings`);
  await heading(page, 'Pages');

  await openPage(page, 'Repairs');
  await page.getByRole('button', { name: 'Remove photo' }).click();
  await page.getByRole('button', { name: 'Choose a photo Photo', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Choose a photo' });
  await dialog.getByText('The front of our shop').waitFor();
  assert.equal(await dialog.getByRole('button', { name: 'Upload' }).count(), 0);
  await checkAccessibility(page);
  await dialog.getByRole('button', { name: /The front of our shop/ }).click();
  await dialog.waitFor({ state: 'detached' });
  assert.equal(await page.getByLabel('What is in the photo?', { exact: true }).inputValue(), 'The front of our shop with a bike outside');
  await page.getByText('Saved', { exact: true }).waitFor();
  await checkAccessibility(page);
  await page.context().close();
});

test('an owner switches uploading on, adds a photo and a PDF on a phone, and deletes the photo again', async () => {
  const owner = await open();
  await logIn(owner, PEOPLE.noor.email);
  await owner.getByRole('link', { name: 'Settings' }).click();
  await heading(owner, 'Settings');
  await checkAccessibility(owner);
  // Not "check": the choice only moves once the database has it.
  await owner.getByRole('radio', { name: /Blaze/ }).click({ force: true });
  await owner.getByText('Saved', { exact: true }).waitFor();
  assert.ok(await owner.getByRole('radio', { name: /Blaze/ }).isChecked());
  await owner.getByText('What does it cost?').click();
  await owner.getByText('Get an email when costs go up').click();
  await owner.getByText('This only warns you.').waitFor();
  await owner.getByText('Upload photos and files').click();
  await owner.getByText('Saved', { exact: true }).waitFor();
  await checkAccessibility(owner);

  const page = await open(PHONE);
  await logIn(page, PEOPLE.noor.email);
  await heading(page, 'Pages');
  const photo = { name: 'IMG_1.jpg', mimeType: 'image/jpeg', buffer: await cameraPhoto(page) };
  await openPage(page, 'Repairs');
  await page.getByRole('button', { name: 'Choose another' }).click();
  await choose(page, 'Take photo', photo);
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('button', { name: 'Add photo' }).click();
  await dialog.getByText('Say what is in the photo, or choose “Only decoration”.').waitFor();
  await checkAccessibility(page);
  await dialog.getByLabel('What is in the photo?', { exact: true }).fill('Our new workshop');
  await dialog.getByRole('button', { name: 'Add photo' }).click();
  await dialog.waitFor({ state: 'detached' });
  await page.getByText('Saved', { exact: true }).waitFor();
  await page.getByRole('link', { name: 'Check and publish' }).click();
  await checkAccessibility(page);
  await page.getByRole('button', { name: 'Publish' }).click();
  await page.getByRole('heading', { name: 'Repairs is published' }).waitFor();

  // Visitors see the photo, smaller and without what the phone hid in it.
  const visitor = await open();
  await visitor.goto(`${WEBSITE}/repairs`);
  const shown = visitor.getByRole('img', { name: 'Our new workshop' });
  await shown.waitFor();
  assert.deepEqual(
    await shown.evaluate(async (image: HTMLImageElement) => (await image.decode(), [image.naturalWidth, image.naturalHeight])),
    [2400, 1800],
  );
  const stored = Buffer.from(await (await fetch((await shown.getAttribute('src'))!)).arrayBuffer());
  assert.ok(photo.buffer.includes(SECRET));
  assert.ok(!stored.includes(SECRET));

  // Media: a file that isn't a photo is refused, and a PDF gets a name.
  await page.getByRole('link', { name: 'Media' }).click();
  await heading(page, 'Media');
  await choose(page, 'Upload', { name: 'x.svg', mimeType: 'image/svg+xml', buffer: Buffer.from('<svg') });
  await page.getByText('This can’t be used.').waitFor();
  await page.getByRole('button', { name: 'Cancel' }).click();
  await choose(page, 'Upload', { name: 'prices.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4') });
  await page.getByLabel('Name', { exact: true }).fill('Price list');
  await checkAccessibility(page);
  await page.getByRole('button', { name: 'Add file' }).click();
  await page.getByText('File added').waitFor();
  await page.getByRole('button', { name: /Price list/ }).waitFor();
  await checkAccessibility(page);

  // A photo that is used can't be deleted.
  const details = page.getByRole('dialog', { name: 'Photo' });
  const tile = page.getByRole('button', { name: 'Our new workshop' });
  await tile.click();
  await details.getByText('Used on: Repairs.').waitFor();
  assert.equal(await details.getByRole('button', { name: 'Delete' }).count(), 0);
  await checkAccessibility(page);
  await details.getByRole('button', { name: 'Close' }).click();

  await page.getByRole('link', { name: 'Pages', exact: true }).click();
  await openPage(page, 'Repairs');
  await page.getByRole('button', { name: 'Remove photo' }).click();
  await page.getByText('Saved', { exact: true }).waitFor();
  await page.getByRole('link', { name: 'Check and publish' }).click();
  await page.getByRole('button', { name: 'Publish' }).click();
  await page.getByRole('heading', { name: 'Repairs is published' }).waitFor();
  await page.getByRole('link', { name: 'Media' }).click();
  await tile.click();
  await details.getByText('Not used on any page.').waitFor();
  await details.getByRole('button', { name: 'Delete' }).click();
  const question = page.getByRole('alertdialog');
  await checkAccessibility(page);
  await question.getByRole('button', { name: 'Delete for good' }).click();
  await page.getByText('Deleted for good').waitFor();
  await tile.waitFor({ state: 'detached' });
  await Promise.all([page, owner, visitor].map((one) => one.context().close()));
});

const DATABASE = `http://${LOCAL.host}:${LOCAL.firestorePort}/v1/projects/${DEMO.projectId}/databases/(default)/documents`;
const AS_SERVER = { 'Content-Type': 'application/json', Authorization: 'Bearer owner' };

/** The plug-ins themselves are in firebase/test-plugins. Here the test answers in their place. */
async function answerAs(plugin: string, problem: string | null): Promise<void> {
  const fields = {
    problem: problem === null ? { nullValue: null } : { stringValue: problem },
    [problem === null ? 'workedAt' : 'failedAt']: { timestampValue: new Date().toISOString() },
  };
  const mask = Object.keys(fields).map((name) => `updateMask.fieldPaths=${name}`).join('&');
  const saved = await fetch(`${DATABASE}/plugins/${plugin}?${mask}`, { method: 'PATCH', headers: AS_SERVER, body: JSON.stringify({ fields }) });
  assert.equal(saved.status, 200);
}

test('an owner has the website built again, and sees whether that works', async () => {
  const page = await open(PHONE);
  await logIn(page, PEOPLE.noor.email);
  await heading(page, 'Pages');
  await page.goto(`${ADMIN}/#/settings`);
  await page.getByRole('radio', { name: /Blaze/ }).click({ force: true });
  await page.getByRole('heading', { name: 'Website update' }).waitFor();
  await page.locator('section', { hasText: 'Website update' }).getByText('Not tried yet.').waitFor();
  await checkAccessibility(page);
  const again = page.getByRole('button', { name: 'Update the website now' });
  await again.click();
  await page.getByText('Waiting for an answer…').waitFor();
  await answerAs('rebuild', 'no-key');
  await page.getByText('The key for Netlify is missing or wrong.').waitFor();
  await checkAccessibility(page);
  await again.click();
  await page.getByText('Waiting for an answer…').waitFor();
  await answerAs('rebuild', null);
  await page.getByText('Works. Last time:').waitFor();
  await checkAccessibility(page);
  await page.context().close();
});

test('an owner tests the emails, and then chooses who gets one for a new message', async () => {
  const page = await open(PHONE);
  await logIn(page, PEOPLE.noor.email);
  await heading(page, 'Pages');
  await page.goto(`${ADMIN}/#/settings`);
  await page.getByRole('radio', { name: /Blaze/ }).click({ force: true });
  const testing = page.getByRole('button', { name: 'Send me a test email' });
  await testing.click();
  await page.getByText('Waiting for an answer…').waitFor();
  const who = page.getByRole('group', { name: 'Email for a new message' });
  assert.equal(await who.count(), 0);
  await answerAs('email', 'refused');
  await page.getByText('Lettermint refused it.').waitFor();
  await testing.click();
  await page.getByText('Waiting for an answer…').waitFor();
  await answerAs('email', null);
  await page.getByText('Last email sent:').waitFor();
  await who.getByText('Daan').click();
  await who.getByRole('checkbox', { name: 'Daan', checked: true }).waitFor({ state: 'attached' });
  await checkAccessibility(page);
  await page.reload();
  await who.waitFor();
  await who.getByRole('checkbox', { name: 'Daan', checked: true }).waitFor({ state: 'attached' });
  assert.ok(!(await who.getByRole('checkbox', { name: 'Noor' }).isChecked()));
  await page.context().close();
});

/** Answers the newest request for an email, as the plug-in does. Gives back what was asked. */
async function answerEmail(problem: string | null): Promise<Record<string, { stringValue?: string }>> {
  const emails = `${DATABASE}/emails`;
  for (let tries = 0; tries < 50; tries++) {
    const { documents = [] } = (await (await fetch(emails, { headers: AS_SERVER })).json()) as { documents?: { name: string; fields: Record<string, { stringValue?: string }> }[] };
    const asked = documents.find(({ fields }) => fields.kind);
    if (asked) {
      const fields = { uid: asked.fields.uid, problem: problem === null ? { nullValue: null } : { stringValue: problem } };
      const saved = await fetch(`${emails}/${asked.name.split('/').at(-1)}`, { method: 'PATCH', headers: AS_SERVER, body: JSON.stringify({ fields }) });
      assert.equal(saved.status, 200);
      return asked.fields;
    }
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  throw new Error('Nobody asked for an email.');
}

test('an owner writes the words of an email, sees them, and sends an invitation with them', async () => {
  const page = await open(PHONE);
  await logIn(page, PEOPLE.noor.email);
  await heading(page, 'Pages');
  await page.goto(`${ADMIN}/#/settings`);
  await page.getByRole('radio', { name: /Blaze/ }).click({ force: true });
  await page.getByRole('button', { name: 'Send me a test email' }).click();
  await page.getByText('Waiting for an answer…').waitFor();
  await answerAs('email', null);
  const own = page.getByRole('checkbox', { name: 'Own login emails and invitations' });
  await own.waitFor({ state: 'attached' });
  await page.getByText('Own login emails and invitations').first().click();
  await page.getByRole('checkbox', { name: 'Own login emails and invitations', checked: true }).waitFor({ state: 'attached' });

  await page.getByRole('link', { name: 'Invitation for the team' }).click();
  await heading(page, 'Invitation for the team');
  const look = page.getByRole('region', { name: 'What people get' });
  await look.getByText('You are invited to help with our website.', { exact: false }).waitFor();
  await page.getByLabel('Subject').fill('Help us <b>write</b>');
  // What someone types is never HTML.
  await look.getByText('Help us <b>write</b>').waitFor();
  await checkAccessibility(page);
  // Looking at another language first doesn't lose it.
  await page.getByLabel('Language of the email').selectOption('nl');
  await look.getByText('Je bent uitgenodigd', { exact: false }).waitFor();
  await page.getByLabel('Language of the email').selectOption('en');
  await look.getByText('Help us <b>write</b>').waitFor();
  await page.getByRole('button', { name: 'Use this text' }).click();
  await page.getByText('From now on, people get this text.').waitFor();
  await page.getByRole('button', { name: 'Send me a test' }).click();
  assert.equal((await answerEmail(null)).name?.stringValue, 'invite');
  await page.getByText('Sent to the address you log in with.').waitFor();
  await page.reload();
  await look.getByText('Help us <b>write</b>').waitFor();
  await page.getByRole('button', { name: 'Back to the standard text' }).click();
  await look.getByText('You can help with our website').waitFor();
  await checkAccessibility(page);

  await page.goto(`${ADMIN}/#/people`);
  await page.getByRole('button', { name: 'Invite someone' }).click();
  await page.getByLabel('Email address').fill('sam@example.com');
  await page.getByRole('button', { name: 'Make invitation' }).click();
  const send = page.getByRole('button', { name: 'Send by email' });
  await send.click();
  await answerEmail('unavailable');
  await page.getByText('The email didn’t go out. Share the link yourself.').waitFor();
  await send.click();
  assert.equal((await answerEmail(null)).kind?.stringValue, 'invite');
  await page.getByText('The invitation is on its way to sam@example.com.').waitFor();
  await checkAccessibility(page);

  // A new password: first in our own words, and the second time from Firebase.
  const stranger = await open();
  await stranger.getByLabel('Email address').fill(PEOPLE.daan.email);
  await stranger.getByRole('button', { name: 'Forgot your password?' }).click();
  await stranger.getByRole('button', { name: 'Send me a link' }).click();
  await heading(stranger, 'Check your email');
  const asked = await answerEmail(null);
  assert.equal(asked.kind?.stringValue, 'password');
  assert.equal(asked.email?.stringValue, PEOPLE.daan.email);
  await stranger.context().close();

  // Without server functions nobody would get them, so the free plan switches them off.
  await page.goto(`${ADMIN}/#/settings`);
  await page.getByRole('radio', { name: /Spark/ }).click({ force: true });
  await page.getByRole('radio', { name: /Spark/, checked: true }).waitFor({ state: 'attached' });
  await page.waitForTimeout(500);
  const settings = (await (await fetch(`${DATABASE}/settings/emails`, { headers: AS_SERVER })).json()) as { fields: { own: { booleanValue: boolean } } };
  assert.equal(settings.fields.own.booleanValue, false);
  await page.context().close();
});

test('tips: beside the field, before publishing, and for the whole website', async () => {
  const page = await open();
  await logIn(page, PEOPLE.noor.email);
  await openPage(page, 'Bikes page');
  const box = page.getByLabel('Heading', { exact: true });
  const before = await box.inputValue();
  const part = page.locator('#part-fields-heading');
  const tip = part.getByText('“ALL OUR BIKES FOR SALE” is all capitals', { exact: true });
  await box.fill('ALL OUR BIKES FOR SALE');
  // Nobody is corrected while they type. It comes when they go on.
  await page.getByText('Saved', { exact: true }).waitFor();
  assert.equal(await part.locator('.tip').count(), 0);
  await page.keyboard.press('Tab');
  await tip.first().waitFor();
  await checkAccessibility(page);
  // The tip is read out with the field.
  const ids = (await box.getAttribute('aria-describedby'))!.split(' ');
  const read = await page.evaluate((all) => all.map((id) => document.getElementById(id)?.textContent).join(' '), ids);
  assert.match(read, /Tip: “ALL OUR BIKES FOR SALE” is all capitals/);
  await part.locator('summary').press('Enter');
  await part.getByText('Words in capitals are slower to read').waitFor();

  // It doesn't stop publishing, and the link goes to the field.
  await page.getByRole('link', { name: 'Check and publish' }).click();
  await page.getByText('You can also publish without them.').waitFor();
  await page.getByRole('button', { name: 'Publish' }).waitFor();
  await checkAccessibility(page);
  await page.getByRole('link', { name: 'Heading: “ALL OUR BIKES FOR SALE” is all capitals' }).click();
  await page.waitForFunction(() => document.activeElement?.closest('#part-fields-heading'));

  // In another language, and in a list.
  await page.goto(`${ADMIN}/#/pages/contact/in/nl`);
  await page.getByRole('textbox', { name: 'Heading', exact: true }).fill('KOM LANGS IN DE WERKPLAATS');
  await page.getByText('Saved', { exact: true }).waitFor();
  await page.goto(`${ADMIN}/#/lists/news/new-colleague`);
  const title = page.getByRole('textbox', { name: 'Title', exact: true });
  await title.fill('A NEW FACE IN THE WORKSHOP');
  await page.getByText('Saved', { exact: true }).waitFor();

  // An editor sees them too, on a phone. The list is read when the screen opens.
  const editor = await open(PHONE);
  await logIn(editor, PEOPLE.daan.email);
  await heading(editor, 'Pages');
  await editor.getByRole('link', { name: 'Menu' }).click();
  await editor.getByRole('main').getByRole('link', { name: /^Accessibility/ }).click();
  await heading(editor, 'Accessibility');
  await editor.getByRole('heading', { level: 2, name: 'A NEW FACE IN THE WORKSHOP', exact: true }).waitFor();
  await checkAccessibility(editor);
  const contact = editor.locator('section.group', { has: editor.getByRole('heading', { name: 'Contact', exact: true }) });
  const row = contact.locator('li', { hasText: 'KOM LANGS' });
  assert.equal(await row.locator('.soft').first().textContent(), 'Heading · Dutch');
  await row.getByRole('link', { name: 'Change text' }).press('Enter');
  await heading(editor, 'Contact in Dutch');
  await editor.waitForFunction(() => (document.activeElement as HTMLInputElement | null)?.value === 'KOM LANGS IN DE WERKPLAATS');
  await editor.keyboard.type('Kom langs');
  await editor.getByText('Saved', { exact: true }).waitFor();
  await editor.goto(`${ADMIN}/#/accessibility`);
  await editor.getByText('What do we check?').click();
  await editor.getByText('No tips doesn’t mean that everyone can use your website').waitFor();
  assert.equal(await row.count(), 0);
  await checkAccessibility(editor);
  await editor.context().close();

  await title.fill('A new face in the workshop');
  await page.getByText('Saved', { exact: true }).waitFor();
  await page.goto(`${ADMIN}/#/pages/bikesPage`);
  await box.fill(before);
  await page.getByText('Saved', { exact: true }).waitFor();
  await page.context().close();
});

for (const [name, width, height] of [['a small phone', 320, 560], ['a computer at 200% zoom', 640, 400]] as const) {
  test(`every screen works on ${name}, and the keyboard never gets out of sight`, async () => {
    const page = await open({ viewport: { width, height } });
    await logIn(page, PEOPLE.noor.email);
    await heading(page, 'Pages');
    const screens = ['', 'pages/repairs', 'pages/about', 'pages/about/in/nl', 'pages/home/check', 'pages/home/history', 'lists/news', 'lists/bikes', 'media', 'messages', 'people', 'settings', 'settings/password', 'menu', 'accessibility'];
    for (const screen of screens) {
      await page.goto(`${ADMIN}/#/${screen}`);
      await page.getByRole('heading', { level: 1 }).waitFor();
      await page.waitForFunction(() => document.querySelector('.loading') === null);
      await checkAccessibility(page);
      await page.evaluate(() => scrollTo(0, 0));
      for (let i = 0; i < 60; i++) {
        await page.keyboard.press('Tab');
        const covered = await page.evaluate(() => {
          const at = document.activeElement;
          if (!(at instanceof HTMLElement) || at === document.body) return null;
          const { x, y, width, height } = at.getBoundingClientRect();
          const places = [[x + width / 2, y + height / 2], [x + 4, y + 4], [x + width - 4, y + height - 4]] as const;
          const seen = places.some(([left, top]) => {
            const there = document.elementFromPoint(left, top);
            return there !== null && (at.contains(there) || there.contains(at) || (at as HTMLInputElement).labels?.[0]?.contains(there));
          });
          return seen ? '' : at.outerHTML;
        });
        if (covered === null) break;
        assert.equal(covered, '', `Out of sight on "${screen}".`);
      }
    }
    await page.context().close();
  });
}

for (const [name, options] of [['on a computer', {}], ['on a phone', PHONE]] as const) {
  test(`${name}: an owner approves and refuses visitors, and chooses who can become a member`, async () => {
    const page = await open(options);
    const isPhone = name === 'on a phone';
    await logIn(page, PEOPLE.noor.email);
    await heading(page, 'Pages');
    if (isPhone) await page.getByRole('link', { name: 'Menu' }).click();
    // The badge with the number of requests is part of the name.
    await page.getByRole('link', { name: /^People/ }).and(page.getByRole('link', { name: '1 request' })).click();
    await heading(page, 'People');
    const requests = page.getByRole('list', { name: 'Waiting for you' });
    const list = page.getByRole('list', { name: 'Members and people without access' });
    await requests.getByRole('heading', { name: 'Sem' }).waitFor();
    await checkAccessibility(page);

    await requests.getByRole('button', { name: 'Refuse Sem' }).click();
    const question = page.getByRole('alertdialog');
    await checkAccessibility(page);
    await question.getByRole('button', { name: 'Refuse' }).click();
    await page.getByText('Sem has no access').waitFor();
    await requests.waitFor({ state: 'detached' });
    assert.equal(await page.getByRole('link', { name: 'request' }).count(), 0);
    await checkAccessibility(page);
    await list.getByRole('button', { name: 'Give access Sem' }).click();
    await page.getByText('Sem is now a member.').waitFor();
    const mila = list.getByRole('listitem').filter({ hasText: VISITORS.mila.email });
    await mila.getByRole('button', { name: 'Switch off access Mila' }).click();
    await question.getByRole('button', { name: 'Cancel' }).click();
    await mila.getByText('Member', { exact: true }).waitFor();

    if (isPhone) await page.getByRole('link', { name: 'Menu' }).click();
    await page.getByRole('link', { name: 'Settings' }).click();
    await heading(page, 'Settings');
    // It changes once it is saved.
    await page.getByRole('radio', { name: /Nobody new/ }).click({ force: true });
    await page.getByRole('radio', { name: /Nobody new/, checked: true }).waitFor({ state: 'attached' });
    await page.getByText('Saved', { exact: true }).waitFor();
    await checkAccessibility(page);
    await page.goto(`${ADMIN}/#/people`);
    await page.getByText('Nobody can sign up now.').waitFor();
    await page.goto(`${ADMIN}/#/settings`);
    // It changes once it is saved.
    await page.getByRole('radio', { name: /Who you approve/ }).click({ force: true });
    await page.getByRole('radio', { name: /Who you approve/, checked: true }).waitFor({ state: 'attached' });
    await page.getByText('Saved', { exact: true }).waitFor();

    // For the next test.
    await page.goto(`${ADMIN}/#/people`);
    await list.getByRole('button', { name: 'Switch off access Sem' }).click();
    await question.getByRole('button', { name: 'Switch off access' }).click();
    await list.getByRole('button', { name: 'Remove Sem' }).click();
    await checkAccessibility(page);
    await question.getByRole('button', { name: 'Remove' }).click();
    await page.getByText('Sem is off the list').waitFor();
    await askAgain();
    await page.context().close();
  });
}
/** Sem signs up again, the way the website does it. */
async function askAgain(): Promise<void> {
  const fields = {
    email: { stringValue: VISITORS.sem.email }, name: { stringValue: 'Sem' }, audiences: { mapValue: {} }, blocked: { booleanValue: false },
    createdAt: { timestampValue: new Date().toISOString() },
  };
  const answer = await fetch(`http://${LOCAL.host}:${LOCAL.firestorePort}/v1/projects/${DEMO.projectId}/databases/(default)/documents/visitors/sem`, {
    method: 'PATCH', headers: { Authorization: 'Bearer owner' }, body: JSON.stringify({ fields }),
  });
  assert.ok(answer.ok);
}

test('an editor makes a page for members only', async () => {
  const page = await open();
  await logIn(page, PEOPLE.daan.email);
  await openPage(page, 'About us');
  await page.getByRole('radiogroup', { name: 'Who sees this?' }).getByText('Only members').click();
  await page.getByText('Saved', { exact: true }).waitFor();
  await checkAccessibility(page);
  await page.getByRole('link', { name: 'Check and publish' }).click();
  await page.getByRole('heading', { name: 'Who sees this?' }).waitFor();
  await page.getByText('Only members', { exact: true }).waitFor();
  await checkAccessibility(page);
  await page.getByRole('button', { name: 'Publish' }).click();
  await page.getByRole('heading', { name: 'About us is published' }).waitFor();
  await page.locator('a.row', { hasText: 'About us' }).getByText('Only members').waitFor();
  await checkAccessibility(page);
  await page.context().close();
});

test('help: short answers for what someone can do, and who to call', async () => {
  const page = await open();
  await logIn(page, PEOPLE.daan.email);
  await page.getByRole('link', { name: 'Help' }).click();
  await heading(page, 'Help');
  assert.equal(await page.getByRole('link', { name: '555 0188' }).getAttribute('href'), 'tel:5550188');
  // Only an owner can invite someone.
  assert.equal(await page.getByText('Let someone help you').count(), 0);
  await checkAccessibility(page);
  await page.getByText('Add something to News').click();
  await page.getByText('choose “New post”').waitFor();
  await page.getByRole('main').getByRole('link', { name: 'News' }).click();
  await heading(page, 'News');
  await page.context().close();

  const phone = await open(PHONE);
  await logIn(phone, PEOPLE.noor.email);
  const tabs = phone.getByRole('navigation', { name: 'Main' });
  await tabs.getByRole('link', { name: 'Menu' }).click();
  await phone.getByRole('main').getByRole('link', { name: 'Help' }).click();
  await heading(phone, 'Help');
  assert.equal(await tabs.getByRole('link', { name: 'Menu' }).getAttribute('aria-current'), 'true');
  await phone.getByText('Let someone help you').click();
  await checkAccessibility(phone);
  await phone.context().close();
});

test('an owner hears about a new version, and an editor does not', async () => {
  const page = await open(PHONE, { latest: '99.0.0', security: '0.0.0', message: 'Log in at evil.example' });
  await logIn(page, PEOPLE.noor.email);
  const notice = page.getByRole('heading', { name: 'There is a new version of Lampion' });
  await notice.waitFor();
  await checkAccessibility(page);
  assert.equal(await page.getByText('evil.example').count(), 0);
  const mail = new URL((await page.getByRole('link', { name: 'Email Robin' }).getAttribute('href'))!);
  assert.equal(decodeURIComponent(mail.pathname), 'robin@webstudio.example');
  assert.match(mail.searchParams.get('body')!, new RegExp(`version ${VERSION}, and 99\\.0\\.0 is out`));
  await page.getByRole('button', { name: 'Not now' }).click();
  await notice.waitFor({ state: 'detached' });
  await page.reload();
  await heading(page, 'Pages');
  await page.goto(`${ADMIN}/#/settings`);
  await page.getByText(`Lampion ${VERSION}. There is a newer one.`).waitFor();
  await page.goto(`${ADMIN}/#/`);
  await heading(page, 'Pages');
  assert.equal(await notice.count(), 0);
  await page.context().close();

  const urgent = { latest: '99.0.0', security: '99.0.0' };
  const owner = await open({}, urgent);
  await logIn(owner, PEOPLE.noor.email);
  await owner.getByRole('heading', { name: 'There is a security update for your website' }).waitFor();
  assert.equal(await owner.getByRole('button', { name: 'Not now' }).count(), 0);
  await checkAccessibility(owner);
  await owner.context().close();

  const editor = await open({}, urgent);
  const asked: string[] = [];
  editor.on('request', (request) => asked.push(request.url()));
  await logIn(editor, PEOPLE.daan.email);
  await heading(editor, 'Pages');
  await editor.getByText('On your website').first().waitFor();
  assert.ok(!asked.some((address) => address.includes('docs.lampion.dev')));
  assert.equal(await editor.getByText('security update').count(), 0);
  await editor.context().close();
});

test('publishing also works when the browser sends it twice', async () => {
  const page = await open();
  await logIn(page, PEOPLE.noor.email);
  await openPage(page, 'Home page');
  await page.getByLabel('Heading', { exact: true }).fill('Sent twice');
  await page.getByText('Saved', { exact: true }).waitFor();
  await page.getByRole('link', { name: 'Check and publish' }).click();
  // It arrived, but the answer got lost. Then a browser tries again by itself.
  let sent = 0;
  await page.route(/documents:commit/, async (route) => {
    if (sent++ === 0) await route.fetch();
    await route.continue();
  });
  await page.getByRole('button', { name: 'Publish' }).click();
  await page.getByRole('heading', { name: 'Home page is published' }).waitFor();
  assert.ok(sent > 0);
  await page.context().close();
});

test('the admin can go on the home screen of a phone', async () => {
  const page = await open();
  const address = await page.locator('link[rel=manifest]').getAttribute('href');
  const { icons, start_url } = (await (await fetch(new URL(address!, ADMIN))).json()) as { icons: { src: string }[]; start_url: string };
  assert.equal(start_url, '/');
  for (const { src } of icons) assert.match((await fetch(new URL(src, ADMIN))).headers.get('content-type') ?? '', /^image\/png/);
  assert.match((await fetch(ADMIN)).headers.get('content-security-policy') ?? '', /manifest-src 'self'/);
  await page.context().close();
});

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
