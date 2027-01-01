/**
 * Makes docs.lampion.dev from the files in `docs`, in `docs-site/dist`.
 *
 *   npm run docs          makes it, and shows it at http://localhost:5180
 *   npm run docs:build    only makes it
 */
import { cpSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { transformWithOxc } from 'vite';
import { groups, HOME } from './pages.ts';
import { addressOf, markdownAddressOf, readDocs, SITE, type Document } from './markdown.ts';
import { notFoundHtml, pageHtml } from './layout.ts';
import { newestUpdates } from './updates.ts';

const here = new URL('./', import.meta.url);
const root = new URL('../', here);
const dist = new URL('dist/', here);

const pages = groups.flatMap((group) => group.pages);
const missing = readdirSync(new URL('docs/', root)).filter((file) => file.endsWith('.md') && !pages.some(({ name }) => `${name}.md` === file));
if (missing.length > 0) throw new Error(`Not in the menu of the docs website yet: ${missing.join(', ')}. Add a line to docs-site/pages.ts.`);

const documents = readDocs(pages);

rmSync(dist, { recursive: true, force: true });
mkdirSync(dist);
const write = (name: string, text: string) => writeFileSync(new URL(name, dist), text);
const copy = (from: string, to: string) => cpSync(new URL(from, root), new URL(to, dist));

documents.forEach((document, i) => {
  write(document.page.name === HOME ? 'index.html' : `${document.page.name}.html`, pageHtml(document, documents[i - 1], documents[i + 1]));
  write(markdownAddressOf(document.page.name), document.markdown);
});
write('404.html', notFoundHtml());

// What the search looks in: each part of a page by itself. The same shape as packages/search uses.
write('search.json', JSON.stringify(documents.flatMap(({ page, title, sections }) => sections.map(({ id, text, words }) => ({
  path: addressOf(page.name) + (id && `#${id}`),
  title: text,
  description: id ? title : '',
  text: words,
})))));

const address = (name: string) => SITE + (name === HOME ? '' : name);
write('sitemap.xml', `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${pages.map(({ name }) => `<url><loc>${address(name)}</loc></url>`).join('\n')}
</urlset>
`);
write('robots.txt', `User-agent: *\nAllow: /\n\nSitemap: ${SITE}sitemap.xml\n`);

// What every admin reads, to see whether there is a newer version. See docs/updating.md.
write('updates.json', newestUpdates(fileURLToPath(root)));

// For AI tools, see https://llmstxt.org.
const INTRO = `# Lampion CMS

> An open-source CMS on Firebase, for websites that someone without technical knowledge will keep up to date. A developer describes the content in lampion.config.ts, and Lampion makes the admin from it.

Lampion is in early development. Only use what these pages describe: what they don't mention doesn't exist yet. Never change the Firebase security rules to make something work, and never use a service account key.
`;
const line = ({ page, title }: Document) => `- [${title}](${SITE}${markdownAddressOf(page.name)}): ${page.about}`;
write('llms.txt', `${INTRO}
Everything for building a website, in one file: ${SITE}llms-full.txt
${groups.map(({ label, contributors, pages: some }) => `
## ${contributors ? 'Optional' : label}

${documents.filter(({ page }) => some.includes(page)).map(line).join('\n')}
`).join('')}`);
const forWebsites = groups.filter(({ contributors }) => !contributors).flatMap((group) => group.pages);
write('llms-full.txt', [INTRO, ...documents.filter(({ page }) => forWebsites.includes(page)).map(({ markdown }) => markdown.trim())].join('\n\n---\n\n') + '\n');

// The browser can't read TypeScript. This takes the types away, and the rest is already what a browser understands.
const script = async (file: string) => (await transformWithOxc(readFileSync(new URL(file, root), 'utf8'), file, { target: 'es2022' })).code;
write('site.js', (await script('docs-site/site.ts')).replace('../packages/search/src/search.ts', './search.js'));
write('search.js', await script('packages/search/src/search.ts'));
copy('docs-site/site.css', 'site.css');
copy('docs-site/images/favicon.svg', 'favicon.svg');
copy('docs-site/images/share.png', 'share.png');
copy('docs/images/lampion-logo.svg', 'logo.svg');
copy('packages/admin/src/fonts/latin.woff2', 'latin.woff2');
copy('packages/admin/src/fonts/latin-ext.woff2', 'latin-ext.woff2');

console.log(`Made ${documents.length} pages in ${fileURLToPath(dist)}`);
if (process.argv.includes('--show')) {
  const { show } = await import('./show.ts');
  console.log(`Open ${(await show(5180)).address}. Stop with Ctrl+C. After a change, run this again.`);
}
