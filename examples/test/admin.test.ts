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
  const context = await browser.newContext(options);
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
  const problems = await page.evaluate(async () => {
    const { axe: checker } = globalThis as unknown as { axe: typeof import('axe-core') };
    const tags = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'];
    // React Aria's own list of things to read out. It may still name a button that is already gone.
    const { violations } = await checker.run({ exclude: '[data-live-announcer]' }, { runOnly: tags });
    return violations.map(({ id, nodes }) => `${id}: ${nodes.map(({ html }) => html).join(' ')}`);
  });
  assert.deepEqual(problems, []);
  const tooWide = await page.evaluate(() => document.documentElement.scrollWidth > innerWidth);
  assert.equal(tooWide, false, 'The page is wider than the screen.');
}

test('a stranger stays outside', async () => {
  const page = await open();
  await heading(page, 'Log in');
  await checkAccessibility(page);
  await logIn(page, PEOPLE.noor.email, 'wrong');
  await page.getByText('don’t belong together').waitFor();
  await page.context().close();
});

for (const [name, options] of [['computer', {}], ['phone', devices['iPhone 13'] ?? {}]] as const) {
  test(`on a ${name}: change a page, check it, publish it, see it on the website`, async () => {
    const { defaultBrowserType: _, ...settings } = options as typeof options & { defaultBrowserType?: string };
    const page = await open(settings);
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
    await page.getByText('2 changes not published').first().waitFor();
    await page.getByText('Saved', { exact: true }).waitFor();
    await checkAccessibility(page);

    // A mistake stops publishing, and the link goes to the right place.
    await page.getByRole('link', { name: 'Check and publish' }).click();
    await heading(page, 'Check your changes to Contact');
    assert.equal(await page.getByRole('button', { name: 'Publish' }).count(), 0);
    await checkAccessibility(page);
    await page.getByRole('link', { name: 'Saturday closes before it opens.' }).click();
    await page.locator('#part-fields-hours').getByText('Saturday closes before it opens.').waitFor();
    await page.getByLabel('Saturday, closes at').selectOption(name === 'phone' ? '15:00' : '14:00');

    await page.getByRole('link', { name: 'Check and publish' }).click();
    await page.getByRole('button', { name: 'Publish' }).click();
    await page.getByRole('heading', { name: 'Contact is published' }).waitFor();
    await checkAccessibility(page);

    await page.goto(`${WEBSITE}/contact`);
    await page.getByRole('link', { name: phone }).waitFor();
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
