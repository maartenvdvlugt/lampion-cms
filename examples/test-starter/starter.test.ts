/**
 * Follows docs/set-up.md: makes a new website, installs it the way a developer does, makes the
 * first owner by hand, and publishes the first page. Only Firebase itself is the test version.
 */
import assert from 'node:assert/strict';
import { spawn, type ChildProcess } from 'node:child_process';
import { once } from 'node:events';
import { cpSync, existsSync, mkdtempSync, readdirSync, readFileSync, realpathSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import { chromium, type Browser } from 'playwright';
import { VERSION } from '../../packages/core/src/version.ts';
import { PACKAGES, run } from '../../scripts/packages.ts';
import { fillProject } from '../../scripts/website-files.ts';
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
  // Not in a folder that is something else.
  assert.throws(() => run(process.execPath, ['scripts/update-website.ts', join(folder, 'app')]), /isn't a website made with/);
});

test('a preview can be updated without a new number, also when npm knows the old one', () => {
  const core = join(folder, 'node_modules/@lampion-cms/core');
  // As in a website that had its own copy of a package.
  const own = join(folder, '../own');
  cpSync(core, own, { recursive: true });
  writeFileSync(join(own, 'changed.js'), '');
  run('npm', ['pack', '--pack-destination', join(folder, 'lampion')], own);
  const lock = JSON.parse(readFileSync(join(folder, 'package-lock.json'), 'utf8'));
  delete lock.packages['node_modules/@lampion-cms/core'];
  writeFileSync(join(folder, 'package-lock.json'), JSON.stringify(lock));
  rmSync(core, { recursive: true });
  run('npm', ['install', '--no-audit', '--no-fund'], folder);
  assert.ok(existsSync(join(core, 'changed.js')));
  run(process.execPath, ['scripts/update-website.ts', folder]);
  run('npm', ['install', '--no-audit', '--no-fund'], folder);
  assert.ok(!existsSync(join(core, 'changed.js')) && existsSync(join(core, 'package.json')));
  run('npm', ['ls', '--all'], folder);
});

test('the address of the admin is in one place, and your own domain everywhere', () => {
  for (const file of ['next.config.ts', 'lampion.ts', 'plugins/index.ts', 'app/[[...path]]/layout.tsx']) assert.doesNotMatch(readFileSync(join(folder, file), 'utf8'), /web\.app|my-project/, file);
  assert.match(readFileSync(join(folder, 'project.ts'), 'utf8'), new RegExp(`const admin = 'https://${DEMO.projectId}\\.web\\.app';`));

  const other = join(folder, '../other');
  const make = (...given: string[]) => run(process.execPath, ['scripts/new-website.ts', other, ...given]);
  assert.throws(() => make(), /Nobody can answer/);
  assert.throws(() => make('Kade Cycles', 'kade-1', 'kade cycles'), /isn't a domain/);
  make('Kade Cycles', '', 'www.Kadecycles.com/');
  const read = (file: string) => readFileSync(join(other, file), 'utf8');
  assert.match(read('lampion.config.ts'), /name: "Kade Cycles", url: 'https:\/\/www\.kadecycles\.com'/);
  assert.match(read('firebase.json'), /frame-src https:\/\/www\.kadecycles\.com;/);
  assert.match(read('project.ts'), /such as to https:\/\/admin\.kadecycles\.com\n/);

  // The project comes later, and again when it turns out to be another one.
  assert.match(read('project.ts'), /projectId: 'my-project'/);
  for (const projectId of ['kade-1', 'kade-cycles-2']) {
    fillProject(other, { projectId, apiKey: `AIza_${projectId}` });
    const filled = read('project.ts');
    for (const part of [`projectId: '${projectId}'`, `apiKey: 'AIza_${projectId}'`, `'${projectId}.firebaseapp.com'`, `'${projectId}.firebasestorage.app'`, `const admin = 'https://${projectId}.web.app'`]) assert.ok(filled.includes(part), part);
    assert.doesNotMatch(filled, /my-project/);
    assert.equal(JSON.parse(read('.firebaserc')).projects.default, projectId);
  }
  writeFileSync(join(other, 'project.ts'), read('project.ts').replace("'https://kade-cycles-2.web.app'", "'https://admin.kadecycles.com'"));
  fillProject(other, { projectId: 'kade-3' });
  assert.match(read('project.ts'), /const admin = 'https:\/\/admin\.kadecycles\.com';/);
  assert.match(read('project.ts'), /apiKey: 'AIza_kade-cycles-2'/);
  for (const bad of ["x'", 'A', '']) assert.throws(() => fillProject(other, { projectId: bad }));
  assert.throws(() => fillProject(other, { projectId: 'kade-3', apiKey: "'; evil()" }));

  // Made before the address was in one place.
  for (const file of readdirSync(join(other, 'lampion'))) renameSync(join(other, 'lampion', file), join(other, 'lampion', file.replace(VERSION, '0.0.1')));
  writeFileSync(join(other, 'package.json'), read('package.json').replaceAll(`-${VERSION}.tgz`, '-0.0.1.tgz'));
  const update = () => run(process.execPath, ['scripts/update-website.ts', other]);
  writeFileSync(join(other, 'next.config.ts'), "export default withLampion({ admin: 'https://my-project.web.app' });");
  assert.match(update(), /One thing to repair first: next\.config\.ts/);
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
  const before = new Map(['AGENTS.md', 'tsconfig.json'].map((file) => [file, readFileSync(join(folder, file), 'utf8')]));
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
  assert.equal(await page.title(), 'Anna’s "Bikes"');
  // Next.js likes to change these by itself.
  for (const file of ['AGENTS.md', 'tsconfig.json']) assert.equal(readFileSync(join(folder, file), 'utf8'), before.get(file), file);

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
