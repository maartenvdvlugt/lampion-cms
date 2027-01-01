/**
 * Follows docs/set-up.md: makes a new website, installs it the way a developer does, makes the
 * first owner by hand, and publishes the first page. Only Firebase itself is the test version.
 */
import assert from 'node:assert/strict';
import { spawn, type ChildProcess } from 'node:child_process';
import { once } from 'node:events';
import { existsSync, mkdtempSync, readdirSync, readFileSync, realpathSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import { chromium, type Browser } from 'playwright';
import { VERSION } from '../../packages/core/src/version.ts';
import { PACKAGES, run } from '../../scripts/packages.ts';
import { DEMO, LOCAL } from '../local.ts';

const WEBSITE = 'http://localhost:3000';
const ADMIN = 'http://localhost:5174';
const folder = join(realpathSync(mkdtempSync(join(tmpdir(), 'lampion-'))), 'shop');
const started: ChildProcess[] = [];
let browser: Browser;

const change = (file: string, from: string, to: string) => {
  const text = readFileSync(join(folder, file), 'utf8');
  assert.ok(text.includes(from), `${file} has no "${from}"`);
  writeFileSync(join(folder, file), text.replace(from, to));
};
const begin = (script: string, options: string[]) =>
  started.push(spawn(process.execPath, [join(folder, 'node_modules', script), ...options], { cwd: folder, stdio: ['ignore', 'ignore', 'inherit'], env: { ...process.env, NEXT_TELEMETRY_DISABLED: '1' } }));

/** As if the website was made with an earlier version, and the developer changed a few things. */
function makeOlder(): void {
  for (const file of readdirSync(join(folder, 'lampion'))) renameSync(join(folder, 'lampion', file), join(folder, 'lampion', file.replace(VERSION, '0.0.1')));
  const text = readFileSync(join(folder, 'package.json'), 'utf8');
  writeFileSync(join(folder, 'package.json'), text.replaceAll(`-${VERSION}.tgz`, '-0.0.1.tgz').replace('"scripts": {', '"scripts": {\n    "mine": "echo",'));
  change('firebase.json', ' https://docs.lampion.dev/updates.json', ' https://www.google.com/recaptcha/');
  writeFileSync(join(folder, 'firebase/firestore.rules'), '// old');
}

before(async () => {
  run(process.execPath, ['scripts/new-website.ts', folder, 'Anna’s "Bikes"', DEMO.projectId]);
  makeOlder();
  run(process.execPath, ['scripts/update-website.ts', folder]);
  run('npm', ['install', '--no-audit', '--no-fund'], folder);
  const installed = process.env.CHROMIUM;
  browser = await chromium.launch(installed ? { executablePath: installed } : {});
}, { timeout: 180_000 });
after(async () => {
  await browser?.close();
  for (const one of started) {
    if (one.exitCode !== null) continue;
    one.kill();
    await once(one, 'exit');
  }
  rmSync(join(folder, '..'), { recursive: true, force: true });
});

test('updating gives it the new version, and keeps what the developer changed', () => {
  assert.deepEqual(readdirSync(join(folder, 'lampion')).sort(), PACKAGES.map((name) => `lampion-cms-${name}-${VERSION}.tgz`).sort());
  const manifest = JSON.parse(readFileSync(join(folder, 'package.json'), 'utf8'));
  for (const name of PACKAGES) assert.equal(manifest.dependencies[`@lampion-cms/${name}`], `file:lampion/lampion-cms-${name}-${VERSION}.tgz`);
  assert.equal(manifest.scripts.mine, 'echo');
  const headers = readFileSync(join(folder, 'firebase.json'), 'utf8');
  assert.match(headers, /connect-src 'self' [^;]*recaptcha\/ [^;]*https:\/\/docs\.lampion\.dev\/updates\.json/);
  assert.match(headers, /default-src 'none'; /);
  assert.match(headers, /frame-ancestors 'none'; /);
  // Nothing to do a second time, and not in a folder that is something else.
  assert.throws(() => run(process.execPath, ['scripts/update-website.ts', folder]), /already/);
  assert.throws(() => run(process.execPath, ['scripts/update-website.ts', join(folder, 'app')]), /isn't a website made with/);
});

test('the new website has no mistakes, and its admin can be built', () => {
  run('npm', ['run', 'typecheck'], folder);
  change('lampion.config.ts', 'https://my-website.example', 'https://annas-bikes.example');
  run(process.execPath, [join(folder, 'node_modules/vite/bin/vite.js'), 'build', 'admin'], folder);
  // The plug-ins are optional, so the website doesn't install what only they need.
  change('lampion.config.ts', 'export default defineConfig({', "export default defineConfig({\n  plugins: { region: 'europe-west1', rebuild: { host: 'netlify' } },");
  run(process.execPath, [join(folder, 'node_modules/vite/bin/vite.js'), 'build', 'plugins'], folder);
  const plugins = readFileSync(join(folder, 'plugins/dist/index.js'), 'utf8');
  assert.match(plugins, /from "firebase-admin\/firestore"/);
  assert.doesNotMatch(plugins, /from "@lampion-cms|from "\.\./);
  assert.ok(!existsSync(join(folder, 'node_modules/firebase-admin')));
  const hosting = readFileSync(join(folder, 'firebase.json'), 'utf8');
  assert.match(hosting, /connect-src [^;]*https:\/\/annas-bikes\.example[ ;]/);
  assert.match(hosting, /frame-src https:\/\/annas-bikes\.example;/);
  for (const file of ['firestore.rules', 'firestore.indexes.json', 'storage.rules']) {
    assert.equal(readFileSync(join(folder, 'firebase', file), 'utf8'), readFileSync(new URL(`../../firebase/${file}`, import.meta.url), 'utf8'));
  }
});

test('from an empty Firebase project to the first page on the website', async () => {
  // Instead of a real Firebase project.
  change('lampion.ts', 'admin: adminAddress,', `admin: adminAddress, local: ${JSON.stringify(LOCAL)},`);
  change('admin/main.ts', 'refresh: true,', `refresh: true, local: ${JSON.stringify({ ...LOCAL, website: WEBSITE })},`);
  begin('next/dist/bin/next', ['dev']);
  begin('vite/bin/vite.js', ['admin']);
  for (const address of [WEBSITE, ADMIN]) {
    for (let tries = 0; !(await fetch(address).then(() => true, () => false)); tries++) {
      assert.ok(tries < 150, `${address} doesn't start`);
      await new Promise((resolve) => setTimeout(resolve, 200));
    }
  }
  const page = await (await browser.newContext({ locale: 'en-GB' })).newPage();
  page.setDefaultTimeout(20_000);
  assert.equal((await page.goto(WEBSITE))?.status(), 404);
  await page.getByText('Publish it in the admin').waitFor();

  // The first owner, as in the Firebase console: a login, and a document with the same id in `team`.
  const asDeveloper = (address: string, method: string, body: object) =>
    fetch(`http://${LOCAL.host}:${address}`, { method, headers: { 'Content-Type': 'application/json', Authorization: 'Bearer owner' }, body: JSON.stringify(body) });
  const login = { email: 'anna@example.com', password: 'a-long-password' };
  const made = await asDeveloper(`${LOCAL.authPort}/identitytoolkit.googleapis.com/v1/projects/${DEMO.projectId}/accounts`, 'POST', login);
  const { localId } = (await made.json()) as { localId: string };
  const fields = { role: { stringValue: 'owner' }, email: { stringValue: login.email }, name: { stringValue: 'Anna' } };
  const added = await asDeveloper(`${LOCAL.firestorePort}/v1/projects/${DEMO.projectId}/databases/(default)/documents/team/${localId}`, 'PATCH', { fields });
  assert.equal(added.status, 200);

  await page.goto(ADMIN);
  await page.getByLabel('Email address').fill(login.email);
  await page.getByLabel('Password').fill(login.password);
  await page.getByRole('button', { name: 'Log in' }).click();
  await page.locator('a.row', { hasText: 'Home page' }).click();
  await page.getByLabel('Heading', { exact: true }).fill('Bikes, fixed today');
  await page.getByText('Saved', { exact: true }).waitFor();
  await page.getByRole('link', { name: 'Preview' }).click();
  await page.frameLocator('iframe').getByRole('heading', { name: 'Bikes, fixed today' }).waitFor();
  await page.getByRole('link', { name: 'Check and publish' }).click();
  await page.getByRole('button', { name: 'Publish' }).click();
  await page.getByText('is published').first().waitFor();

  const html = await (await fetch(WEBSITE)).text();
  assert.match(html, /<h1>Bikes, fixed today<\/h1>/);
  await page.goto(WEBSITE);
  await page.getByRole('searchbox').fill('fixed');
  await page.getByRole('search').getByRole('link', { name: 'Home' }).waitFor();
  assert.match(html, /<title>Anna’s &quot;Bikes&quot;<\/title>/);
});
