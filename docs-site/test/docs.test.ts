/** Makes the docs website and uses it in a real browser. Needs no Firebase. */
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { after, before, test } from 'node:test';
import { chromium, devices, type Browser, type BrowserContextOptions, type Page } from 'playwright';
import '../build.ts';
import { show } from '../show.ts';
import { groups } from '../pages.ts';
import { addressOf, idsIn } from '../markdown.ts';

const dist = new URL('../dist/', import.meta.url);
const read = (name: string) => readFileSync(new URL(name, dist), 'utf8');
const axe = readFileSync(new URL(import.meta.resolve('axe-core/axe.min.js')), 'utf8');
const names = groups.flatMap(({ pages }) => pages.map(({ name }) => name));

let browser: Browser;
let site: string;
let stop: () => Promise<void>;
before(async () => {
  ({ address: site, stop } = await show(5181));
  const installed = process.env.CHROMIUM;
  browser = await chromium.launch(installed ? { executablePath: installed } : {});
});
after(async () => {
  await browser?.close();
  await stop?.();
});

async function open(path: string, options: BrowserContextOptions = {}): Promise<Page> {
  // The policy of the website would also stop the accessibility check. One test looks at the policy itself.
  const context = await browser.newContext({ bypassCSP: true, permissions: ['clipboard-read', 'clipboard-write'], ...options });
  context.setDefaultTimeout(10_000);
  const page = await context.newPage();
  page.on('pageerror', (error) => assert.fail(error));
  await page.goto(site + path);
  return page;
}

test('headings get the same address as on GitHub', () => {
  assert.deepEqual([...idsIn('# A\n## 1. Make the `Firebase` project\n## What the rules don\'t protect, or do\n## A')], ['a', '1-make-the-firebase-project', 'what-the-rules-dont-protect-or-do', 'a-1']);
});

test('every link inside the website goes somewhere', () => {
  const pages = readdirSync(dist).filter((file) => file.endsWith('.html') && file !== '404.html');
  assert.equal(pages.length, names.length);
  for (const file of pages) {
    const html = read(file);
    for (const [, href = ''] of html.matchAll(/ href="([^"]+)"/g)) {
      if (/^https?:/.test(href)) continue;
      const [path = '', id] = href.split('#');
      const there = path === '' ? file : path === './' ? 'index.html' : path.includes('.') ? path : `${path}.html`;
      assert.ok(readdirSync(dist).includes(there), `${file}: ${href}`);
      if (id) assert.ok(read(there).includes(` id="${id}"`), `${file}: ${href}`);
    }
  }
});

test('AI tools get every page as text, with full addresses', () => {
  const list = read('llms.txt');
  for (const [, file] of list.matchAll(/\(https:\/\/docs\.lampion\.dev\/([^)]+)\)/g)) assert.ok(read(file!).startsWith('# '));
  for (const name of names.slice(1)) assert.ok(list.includes(`/${name}.md)`), name);
  const all = read('llms-full.txt');
  assert.ok(all.includes('## 3. Make the first owner'));
  assert.ok(all.includes('](https://docs.lampion.dev/security-rules.md'));
  assert.doesNotMatch(all.replace(/```[\s\S]*?```/g, ''), /\]\((?!https:\/\/)/);
});

for (const [kind, options] of [['a computer', { viewport: { width: 1280, height: 800 } }], ['a phone', devices['iPhone 15']]] as const) {
  test(`every page is accessible and fits on ${kind}`, async () => {
    const page = await open('', options);
    for (const name of [...names, 'does-not-exist.html']) {
      await page.goto(site + (name === 'does-not-exist.html' ? '404.html' : addressOf(name)));
      await page.evaluate(axe);
      const problems = await page.evaluate(async () => {
        const { axe: checker } = globalThis as unknown as { axe: typeof import('axe-core') };
        const { violations } = await checker.run({ runOnly: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'] });
        return violations.map(({ id, nodes }) => `${id}: ${nodes.map(({ html }) => html).join(' ')}`);
      });
      assert.deepEqual(problems, [], name);
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false, `${name} is wider than the screen`);
    }
    await page.context().close();
  });
}

test('search with the keyboard', async () => {
  const page = await open('try-it');
  const field = page.getByLabel('Search the docs');
  await field.fill('first owner');
  await page.locator('#results a').first().waitFor();
  assert.match(await page.locator('search [role=status]').innerText(), /result/);
  assert.match(await page.locator('#results a').first().innerText(), /3\. Make the first owner/);
  await field.press('ArrowDown');
  await page.keyboard.press('Escape');
  assert.equal(await page.locator('#results').isVisible(), false);
  assert.equal(await field.inputValue(), 'first owner');
  await field.press('Enter');
  await page.waitForURL(/firebase-by-hand#3-make-the-first-owner$/);

  await page.getByLabel('Search the docs').fill('xyzzy');
  await page.locator('#results', { hasText: 'Nothing found' }).waitFor();
  await page.context().close();
});

test('on a phone, the menu opens and closes', async () => {
  const page = await open('nextjs', devices['iPhone 15']);
  const menu = page.getByRole('navigation', { name: 'Pages', exact: true });
  assert.equal(await menu.isVisible(), false);
  await page.getByRole('button', { name: 'Menu' }).click();
  assert.equal(await menu.locator('[aria-current]').innerText(), 'With Next.js');
  await menu.getByRole('link', { name: 'The security rules' }).click();
  await page.getByRole('heading', { level: 1, name: 'The security rules' }).waitFor();
  assert.equal(await page.getByRole('navigation', { name: 'Pages', exact: true }).isVisible(), false);
  await page.context().close();
});

test('the list before going live remembers what is ticked', async () => {
  const page = await open('before-you-go-live');
  const tick = page.getByRole('checkbox', { name: /2-step verification/ });
  await tick.check();
  await page.reload();
  assert.equal(await tick.isChecked(), true);
  assert.equal(await page.getByRole('checkbox', { checked: true }).count(), 1);
  await page.getByRole('button', { name: 'Start again' }).click();
  await page.reload();
  assert.equal(await tick.isChecked(), false);
  await page.context().close();
});

test('code can be copied', async () => {
  const page = await open('try-it');
  await page.getByRole('button', { name: 'Copy' }).first().click();
  await page.getByRole('button', { name: 'Copied' }).waitFor();
  assert.match(await page.evaluate(() => navigator.clipboard.readText()), /^git clone .*\ncd lampion-cms\n/);
  await page.context().close();
});

test('works without scripts, and its own policy stops nothing it needs', async () => {
  const page = await open('set-up', { javaScriptEnabled: false, ...devices['iPhone 15'] });
  assert.equal(await page.getByRole('navigation', { name: 'Pages', exact: true }).isVisible(), true);
  assert.equal(await page.getByLabel('Search the docs').isVisible(), false);
  await page.context().close();

  const strict = await browser.newPage();
  const refused: string[] = [];
  strict.on('console', (message) => { if (message.type() === 'error') refused.push(message.text()); });
  await strict.goto(`${site}set-up`);
  await strict.getByLabel('Search the docs').fill('rules');
  await strict.locator('#results a').first().waitFor();
  assert.deepEqual(refused, []);
  await strict.close();
});
