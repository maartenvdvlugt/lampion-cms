/** Turns a page from `docs` into HTML, the way GitHub shows it. Checks every link on the way. */
import { existsSync, readFileSync, statSync } from 'node:fs';
import { posix } from 'node:path';
import { Marked, type Token, type Tokens } from 'marked';
import { HOME, type Page } from './pages.ts';
import { icon, type IconName } from './icons.ts';

const ROOT = new URL('../', import.meta.url);
const GITHUB = 'https://github.com/maartenvdvlugt/lampion-cms';

export const SITE = 'https://docs.lampion.dev/';

export interface Heading {
  id: string;
  level: number;
  text: string;
}
/** A heading with the text below it. What the search looks in. */
export interface Section extends Heading {
  words: string;
}
export interface Document {
  page: Page;
  title: string;
  html: string;
  sections: Section[];
  /** The page as Markdown, with links that work outside GitHub. */
  markdown: string;
}

export const addressOf = (name: string) => (name === HOME ? './' : name);
export const markdownAddressOf = (name: string) => `${name === HOME ? 'index' : name}.md`;
export const sourceOf = (name: string) => `${GITHUB}/blob/main/docs/${name}.md`;

const escape = (text: string) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

const NOTICES: Record<string, { label: string; icon: IconName; look: string }> = {
  NOTE: { label: 'Note', icon: 'info', look: 'calm' },
  TIP: { label: 'Tip', icon: 'tip', look: 'calm' },
  IMPORTANT: { label: 'Important', icon: 'important', look: 'attention' },
  WARNING: { label: 'Warning', icon: 'warning', look: 'attention' },
  CAUTION: { label: 'Never do this', icon: 'never', look: 'danger' },
};

/** The words in a piece of Markdown, without its marks. */
function words(tokens: readonly Token[] | undefined): string {
  return (tokens ?? []).map((token) => {
    if (token.type === 'table') {
      const { header, rows } = token as Tokens.Table;
      return [header, ...rows].map((row) => row.map((cell) => words(cell.tokens)).join(' · ')).join(' · ');
    }
    if (token.type === 'list') return (token as Tokens.List).items.map((item) => words(item.tokens)).join(' · ');
    if (token.type === 'br' || token.type === 'space') return ' ';
    if ('tokens' in token && token.tokens) return words(token.tokens);
    return 'text' in token ? String(token.text) : '';
  }).join('');
}

/** The same ids as GitHub gives, so a link works in both places. */
function headingIds() {
  const used = new Map<string, number>();
  return (text: string) => {
    const id = text.trim().toLowerCase().replace(/[^\p{L}\p{N}\p{M}_\- ]/gu, '').replace(/ /g, '-');
    const times = used.get(id) ?? 0;
    used.set(id, times + 1);
    return times === 0 ? id : `${id}-${times}`;
  };
}

export const idsIn = (markdown: string): Set<string> => {
  const idOf = headingIds();
  return new Set(new Marked().lexer(markdown).filter((token) => token.type === 'heading').map((token) => idOf(words((token as Tokens.Heading).tokens))));
};

export function readDocs(pages: readonly Page[]): Document[] {
  const sources = new Map(pages.map(({ name }) => [name, readFileSync(new URL(`docs/${name}.md`, ROOT), 'utf8')]));
  const ids = new Map([...sources].map(([name, source]) => [name, idsIn(source)]));
  const problems: string[] = [];

  /** Where a link goes: to another page of this website, or to a file on GitHub. */
  const target = (from: string, href: string): { page?: string; hash: string; address?: string } => {
    if (/^(https?:|mailto:)/.test(href)) return { hash: '', address: href };
    const [path = '', fragment = ''] = href.split('#');
    const hash = fragment && `#${fragment}`;
    const file = path === '' ? `docs/${from}.md` : posix.normalize(posix.join('docs', path));
    const name = /^docs\/([^/]+)\.md$/.exec(file)?.[1];
    if (name !== undefined && sources.has(name)) {
      if (fragment && !ids.get(name)!.has(fragment)) problems.push(`docs/${from}.md: there is no heading for ${href}`);
      return { page: name, hash };
    }
    const onDisk = new URL(file, ROOT);
    if (file.startsWith('..') || !existsSync(onDisk)) {
      problems.push(`docs/${from}.md: there is no file for ${href}`);
      return { hash, address: href };
    }
    return { hash: '', address: `${GITHUB}/${statSync(onDisk).isDirectory() ? 'tree' : 'blob'}/main/${file}${hash}` };
  };

  const documents = pages.map((page): Document => {
    const source = sources.get(page.name)!;
    const idOf = headingIds();
    const sections: Section[] = [];
    let title = '';
    let ticks = 0;

    const marked = new Marked({
      renderer: {
        heading({ tokens, depth }) {
          const text = words(tokens);
          const id = idOf(text);
          const inner = this.parser.parseInline(tokens);
          if (depth === 1) return `<h1>${inner}</h1>\n`;
          return `<h${depth} id="${id}">${inner} <a class="here" href="#${id}" aria-label="Link to “${escape(text)}”">${icon('link')}</a></h${depth}>\n`;
        },
        link({ href, tokens }) {
          const { page: name, hash, address } = target(page.name, href);
          const to = name === undefined ? address! : name === page.name ? hash || addressOf(name) : addressOf(name) + hash;
          return `<a href="${escape(to)}">${this.parser.parseInline(tokens)}</a>`;
        },
        blockquote({ tokens }) {
          const inner = this.parser.parse(tokens);
          const kind = /^<p>\[!([A-Z]+)\]\s*/.exec(inner);
          const notice = kind && NOTICES[kind[1]!];
          if (!notice) return `<blockquote>${inner}</blockquote>\n`;
          return `<div class="notice ${notice.look}">${icon(notice.icon)}<div><strong>${notice.label}</strong><p>${inner.slice(kind[0].length)}</div></div>\n`;
        },
        code({ text, lang }) {
          // `tabindex`, so that someone without a mouse can scroll a long line.
          return `<div class="code"><pre tabindex="0" role="group" aria-label="Code"${lang ? ` data-language="${escape(lang)}"` : ''}><code>${escape(text)}</code></pre></div>\n`;
        },
        table({ header, rows }) {
          const cells = (row: readonly Tokens.TableCell[], tag: 'th' | 'td') =>
            row.map(({ tokens }) => (tag === 'th' && tokens.length === 0 ? '<td></td>' : `<${tag}>${this.parser.parseInline(tokens)}</${tag}>`)).join('');
          return `<div class="table" tabindex="0" role="group" aria-label="Table"><table><thead><tr>${cells(header, 'th')}</tr></thead><tbody>${rows.map((row) => `<tr>${cells(row, 'td')}</tr>`).join('')}</tbody></table></div>\n`;
        },
        listitem(item) {
          if (!item.task) return `<li>${this.parser.parse(item.tokens)}</li>\n`;
          const id = `tick-${++ticks}`;
          // The checkbox itself is a token too. Ours can really be ticked.
          const inner = this.parser.parse(item.tokens.filter(({ type }) => type !== 'checkbox'));
          return `<li class="task"><input type="checkbox" id="${id}"><label for="${id}">${inner.replace(/^<p>|<\/p>\s*$/g, '')}</label></li>\n`;
        },
        image() {
          problems.push(`docs/${page.name}.md: pictures aren't supported yet. Add them to docs-site/markdown.ts`);
          return '';
        },
        html({ text }) {
          problems.push(`docs/${page.name}.md: write Markdown, and not HTML: ${text.trim()}`);
          return '';
        },
      },
    });

    const sectionIds = headingIds();
    const tokens = marked.lexer(source);
    for (const token of tokens) {
      if (token.type === 'heading') {
        const text = words(token.tokens);
        const id = sectionIds(text);
        if (token.depth === 1) title = text;
        sections.push({ id: token.depth === 1 ? '' : id, level: token.depth, text, words: '' });
      } else if (token.type !== 'space' && token.type !== 'hr') {
        const last = sections.at(-1);
        if (!last) problems.push(`docs/${page.name}.md: starts without a title`);
        else last.words += `${last.words && ' · '}${words('tokens' in token && token.tokens ? token.tokens : [token]).replace(/\[![A-Z]+\]/, '').replace(/\s+/g, ' ').trim()}`;
      }
    }
    const html = marked.parser(tokens);

    // In the Markdown, only the links change. Code blocks stay exactly as they are.
    const markdown = source.split(/(^```[\s\S]*?^```)/m).map((part, i) => (i % 2 ? part : part.replace(/\]\(([^)\s]+)\)/g, (_, href: string) => {
      const { page: name, hash, address } = target(page.name, href);
      return `](${name === undefined ? address : `${SITE}${markdownAddressOf(name)}${hash}`})`;
    }))).join('');

    return { page, title, html, sections, markdown };
  });

  if (problems.length > 0) throw new Error(`The docs have mistakes:\n${[...new Set(problems)].map((problem) => `- ${problem}`).join('\n')}`);
  return documents;
}
