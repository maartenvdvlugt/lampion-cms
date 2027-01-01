/** The HTML around a page. */
import { groups, HOME, type Page } from './pages.ts';
import { addressOf, markdownAddressOf, SITE, sourceOf, type Document } from './markdown.ts';
import { icon } from './icons.ts';

const escape = (text: string) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');

// GitHub Pages can't send headers, so the policy is in the page itself.
const POLICY = "default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self'; font-src 'self'; connect-src 'self'; base-uri 'none'; form-action 'none'";

interface Shell {
  title: string;
  about: string;
  /** Null for a page that search engines must not show. */
  page: Page | null;
  /** In front of every address. Empty, except for the page that GitHub shows at any address. */
  base?: string;
  main: string;
}

function shell({ title, about, page, base = '', main }: Shell): string {
  const canonical = page && SITE + (page.name === HOME ? '' : page.name);
  const link = (name: string) => (base ? base + (name === HOME ? '' : name) : addressOf(name));
  const menu = groups.map(({ label, pages }, i) => `
      <h2 id="menu-${i}">${label}</h2>
      <ul aria-labelledby="menu-${i}">${pages.map((one) => `
        <li><a href="${link(one.name)}"${one === page ? ' aria-current="page"' : ''}>${escape(one.label)}</a></li>`).join('')}
      </ul>`).join('');

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="${POLICY}">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escape(title)}</title>
<meta name="description" content="${escape(about)}">
${canonical ? `<link rel="canonical" href="${canonical}">
<link rel="alternate" type="text/markdown" href="${markdownAddressOf(page.name)}" title="This page as Markdown">
<meta property="og:type" content="article">
<meta property="og:site_name" content="Lampion docs">
<meta property="og:title" content="${escape(title)}">
<meta property="og:description" content="${escape(about)}">
<meta property="og:url" content="${canonical}">
<meta property="og:image" content="${SITE}share.png">
<meta property="og:image:alt" content="Lampion. The CMS you can hand over.">
<meta name="twitter:card" content="summary_large_image">` : '<meta name="robots" content="noindex">'}
<link rel="icon" href="${base}favicon.svg" type="image/svg+xml">
<link rel="preload" href="${base}latin.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="${base}site.css">
<script type="module" src="${base}site.js"></script>
</head>
<body>
<a class="skip" href="#main">Skip to the text</a>
<header>
  <a class="logo" href="${link(HOME)}"><img src="${base}logo.svg" alt="Lampion" width="130" height="36"><span>Docs</span></a>
  <search>
    <label for="query" class="hide">Search the docs</label>
    ${icon('search')}<input id="query" type="search" placeholder="Search" autocomplete="off" spellcheck="false">
    <p class="hide" role="status"></p>
    <div id="results" hidden></div>
  </search>
  <button id="menu-button" type="button" aria-expanded="false" aria-controls="menu">${icon('menu')}Menu</button>
  <a class="github" href="https://github.com/maartenvdvlugt/lampion-cms">GitHub${icon('outside')}</a>
</header>
<div class="columns">
  <nav id="menu" aria-label="Pages">${menu}
  </nav>
${main}
</div>
</body>
</html>
`;
}

export function pageHtml(document: Document, before: Document | undefined, after: Document | undefined): string {
  const { page, title, html, sections } = document;
  const parts = sections.filter(({ level }) => level === 2);
  const contents = parts.length < 3 ? '' : parts.map(({ id, text }) => `<li><a href="#${id}">${escape(text)}</a></li>`).join('');
  const step = (to: Document | undefined, kind: 'back' | 'next') =>
    to ? `<a class="${kind}" href="${addressOf(to.page.name)}" rel="${kind === 'back' ? 'prev' : 'next'}">${kind === 'back' ? icon('back') : ''}<span><small>${kind === 'back' ? 'Before' : 'Next'}</small>${escape(to.page.label)}</span>${kind === 'next' ? icon('next') : ''}</a>` : '';

  return shell({
    // The home page says what it is. The others say where they belong.
    title: page.name === HOME ? 'Lampion docs: the CMS you can hand over' : `${title} · Lampion docs`,
    about: page.about,
    page,
    main: `  <main id="main" tabindex="-1">
    ${contents && `<details class="contents"><summary>On this page</summary><ul>${contents}</ul></details>`}
    <article>${html}</article>
    <nav class="steps" aria-label="Before and next">${step(before, 'back')}${step(after, 'next')}</nav>
    <footer>
      <a href="${sourceOf(page.name)}">${icon('edit')}Improve this page on GitHub</a>
      <a href="${markdownAddressOf(page.name)}">${icon('text')}This page for AI tools</a>
    </footer>
  </main>
  ${contents && `<nav class="contents" aria-labelledby="contents"><h2 id="contents">On this page</h2><ul>${contents}</ul></nav>`}`,
  });
}

/** GitHub Pages shows this at every address that doesn't exist. */
export const notFoundHtml = () => shell({
  title: 'Not found · Lampion docs',
  about: 'This page doesn’t exist.',
  page: null,
  base: '/',
  main: `  <main id="main" tabindex="-1">
    <article><h1>This page doesn’t exist</h1><p>Look in the menu, or search for it.</p></article>
  </main>`,
});
