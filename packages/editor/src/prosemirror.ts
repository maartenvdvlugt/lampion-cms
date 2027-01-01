/**
 * Typing inside one text block. The only file that knows ProseMirror.
 *
 * ProseMirror handles the cursor, phone keyboards, pasting and undo. What goes in and comes
 * out is our own format (`TextPart[]`), so another engine could take its place.
 */
import { safeLink, type TextPart, type TextPiece } from '@lampion-cms/core';
import { autoJoin, baseKeymap, chainCommands, setBlockType, toggleMark } from 'prosemirror-commands';
import { history, redo, undo } from 'prosemirror-history';
import { keymap } from 'prosemirror-keymap';
import { DOMParser as Parser, Schema, type Node as Doc, type ParseOptions } from 'prosemirror-model';
import { liftListItem, splitListItem, wrapInList } from 'prosemirror-schema-list';
import { EditorState, type Command } from 'prosemirror-state';
import { EditorView } from 'prosemirror-view';

// ---------- What a text can have ----------

const schema = new Schema({
  nodes: {
    doc: { content: '(paragraph | heading | list)+' },
    paragraph: { content: 'text*', parseDOM: [{ tag: 'p' }], toDOM: () => ['p', 0] },
    heading: {
      content: 'text*',
      attrs: { level: { default: 2 } },
      // The title of the page is level 1, so a pasted one becomes level 2.
      parseDOM: ['h1', 'h2', 'h3', 'h4', 'h5', 'h6'].map((tag, i) => ({ tag, attrs: { level: i < 2 ? 2 : 3 } })),
      toDOM: (node) => [`h${node.attrs.level}`, 0],
    },
    list: {
      content: 'item+',
      attrs: { style: { default: 'bullet' } },
      parseDOM: [{ tag: 'ul' }, { tag: 'ol', attrs: { style: 'number' } }],
      toDOM: (node) => [node.attrs.style === 'number' ? 'ol' : 'ul', 0],
    },
    item: { content: 'paragraph', defining: true, parseDOM: [{ tag: 'li' }], toDOM: () => ['li', 0] },
    text: {},
  },
  marks: {
    link: {
      attrs: { href: {} },
      // Typing after a link isn't part of the link.
      inclusive: false,
      parseDOM: [{ tag: 'a[href]', getAttrs: (element) => hrefOf(element.getAttribute('href')) }],
      toDOM: (mark) => ['a', { href: mark.attrs.href }, 0],
    },
    bold: {
      parseDOM: [
        { tag: 'strong' },
        // Google Docs puts a whole text in <b style="font-weight: normal">.
        { tag: 'b', getAttrs: (element) => (element.style.fontWeight === 'normal' ? false : null) },
        { style: 'font-weight', getAttrs: (value) => (/^(?:bold(?:er)?|[6-9]\d\d)$/.test(value) ? null : false) },
      ],
      toDOM: () => ['strong', 0],
    },
    italic: { parseDOM: [{ tag: 'i' }, { tag: 'em' }, { style: 'font-style=italic' }], toDOM: () => ['em', 0] },
  },
});
const { paragraph, heading, list, item } = schema.nodes;
const { bold, italic, link } = schema.marks;

function hrefOf(value: unknown): { href: string } | false {
  const href = safeLink(value);
  return href === null ? false : { href };
}

// ---------- Our format ----------

const pieces = (text: TextPiece[]): Doc[] =>
  text
    .filter((piece) => piece.text !== '')
    .map((piece) =>
      schema.text(piece.text, [
        ...(piece.link === undefined ? [] : [link.create({ href: piece.link })]),
        ...(piece.bold ? [bold.create()] : []),
        ...(piece.italic ? [italic.create()] : []),
      ]),
    );

export function toDoc(parts: TextPart[]): Doc {
  const nodes = parts.flatMap((part): Doc[] => {
    if (part.type === 'paragraph') return [paragraph.create(null, pieces(part.text))];
    if (part.type === 'heading') return [heading.create({ level: part.level }, pieces(part.text))];
    const items = part.items.map(({ text }) => item.create(null, paragraph.create(null, pieces(text))));
    return items.length > 0 ? [list.create({ style: part.style }, items)] : [];
  });
  return schema.node('doc', null, nodes.length > 0 ? nodes : [paragraph.create()]);
}

/** Leaves out empty lines. The design of the website makes the space between parts. */
export function fromDoc(doc: Doc): TextPart[] {
  const textOf = (node: Doc): TextPiece[] =>
    node.children.map((child) => {
      const href = link.isInSet(child.marks)?.attrs.href as string | undefined;
      return {
        text: child.text ?? '',
        ...(bold.isInSet(child.marks) && { bold: true as const }),
        ...(italic.isInSet(child.marks) && { italic: true as const }),
        ...(href !== undefined && { link: href }),
      };
    });
  return doc.children.flatMap((node): TextPart[] => {
    if (node.textContent.trim() === '') return [];
    if (node.type === heading) return [{ type: 'heading', level: node.attrs.level, text: textOf(node) }];
    if (node.type !== list) return [{ type: 'paragraph', text: textOf(node) }];
    const items = node.children.filter((child) => child.textContent.trim() !== '').map((child) => ({ text: textOf(child.child(0)) }));
    return [{ type: 'list', style: node.attrs.style, items }];
  });
}

// ---------- Pasting ----------

/** Word, Google Docs and websites each have their own way to make a list or a new line. */
class PasteParser extends Parser {
  override parseSlice(dom: Node, options?: ParseOptions) {
    clean(dom as HTMLElement);
    return super.parseSlice(dom, options);
  }
}

/** `root` isn't part of the page, so nothing in it runs or loads. */
function clean(root: HTMLElement): void {
  const page = root.ownerDocument;
  for (const element of root.querySelectorAll('style, script, title, template')) element.remove();

  // Word: a list is a row of paragraphs, and the bullets are ordinary text.
  for (const p of root.querySelectorAll('p[class*="MsoList"]')) {
    const mark = p.querySelector('[style*="mso-list:Ignore" i], [style*="mso-list: Ignore" i]');
    const tag = /^\s*[\da-z]+[.)]/i.test(mark?.textContent ?? '') ? 'OL' : 'UL';
    mark?.remove();
    const row = page.createElement('li');
    row.append(...p.childNodes);
    const before = p.previousElementSibling;
    if (before?.tagName === tag && before.hasAttribute('data-word')) {
      before.append(row);
      p.remove();
    } else {
      const rows = page.createElement(tag);
      rows.setAttribute('data-word', '');
      rows.append(row);
      p.replaceWith(rows);
    }
  }
  // Our lists have one level. What was deeper comes right after.
  for (const inner of root.querySelectorAll('ul ul, ul ol, ol ul, ol ol')) {
    const row = inner.parentElement?.closest('li');
    if (row && root.contains(row)) {
      row.after(...inner.children);
      inner.remove();
    } else inner.replaceWith(...inner.children);
  }
  // A table becomes a paragraph per row.
  for (const table of root.querySelectorAll('table')) {
    for (const row of table.querySelectorAll('tr')) {
      const p = page.createElement('p');
      for (const cell of row.querySelectorAll('td, th')) p.append(cell.textContent?.trim() ?? '', ' ');
      table.before(p);
    }
    table.remove();
  }
  // A new line inside a paragraph becomes a paragraph. In a list or a heading it becomes a space.
  for (const br of root.querySelectorAll('br')) {
    const block = br.parentElement?.closest('p, div, li, h1, h2, h3, h4, h5, h6');
    if (!block || block === root || !root.contains(block) || !/^(?:P|DIV)$/.test(block.tagName) || block.closest('li')) {
      br.replaceWith(' ');
      continue;
    }
    const before = page.createRange();
    before.setStart(block, 0);
    before.setEndBefore(br);
    const p = page.createElement('p');
    p.append(before.extractContents());
    block.before(p);
    br.remove();
  }
}

// ---------- The editor ----------

export type BlockKind = 'text' | 'heading' | 'small-heading' | 'bullet' | 'number';

/** What the buttons show about the place of the cursor. */
export interface Look {
  kind: BlockKind;
  bold: boolean;
  italic: boolean;
  /** The address when the cursor is in a link. */
  link: string | null;
}

export interface TextEditorOptions {
  parts: TextPart[];
  /** Such as `aria-labelledby`. */
  attributes: Record<string, string>;
  onChange: (parts: TextPart[]) => void;
  onLook: (look: Look) => void;
}

export interface TextEditor {
  /** Puts in another text, for example after an undo elsewhere. */
  set(parts: TextPart[]): void;
  setAttributes(attributes: Record<string, string>): void;
  /** Changes the paragraphs that are selected. The same list again makes it ordinary text. */
  setKind(kind: BlockKind): void;
  toggle(mark: 'bold' | 'italic'): void;
  /** On the selection, or the whole link around the cursor. Without either, the address is added as text. Null removes it. */
  setLink(href: string | null): void;
  focus(): void;
  stop(): void;
}

function lookOf(state: EditorState): Look {
  const { $from, from, to, empty } = state.selection;
  const marks = state.storedMarks ?? $from.marks();
  const has = (type: typeof bold) => (empty ? type.isInSet(marks) !== undefined : state.doc.rangeHasMark(from, to, type));
  const around = $from.depth >= 2 ? $from.node(1) : $from.parent;
  const kind =
    around.type === list ? (around.attrs.style as 'bullet' | 'number')
    : around.type === heading ? (around.attrs.level === 2 ? 'heading' : 'small-heading')
    : 'text';
  return { kind, bold: has(bold), italic: has(italic), link: linkAround(state)?.href ?? null };
}

/** The whole link at the start of the selection. */
function linkAround(state: EditorState): { from: number; to: number; href: string } | null {
  const { $from } = state.selection;
  const { parent } = $from;
  const start = $from.start();
  const at = [parent.childAfter($from.parentOffset), parent.childBefore($from.parentOffset)].find(
    ({ node }) => node && link.isInSet(node.marks),
  );
  const mark = at?.node && link.isInSet(at.node.marks);
  if (!at || !mark) return null;
  // One link can be several pieces, when a part of it is bold.
  let [first, last] = [at.index, at.index];
  while (first > 0 && mark.isInSet(parent.child(first - 1).marks)) first--;
  while (last < parent.childCount - 1 && mark.isInSet(parent.child(last + 1).marks)) last++;
  let [from, to] = [start, start];
  parent.forEach((node, offset, i) => {
    if (i === first) from = start + offset;
    if (i === last) to = start + offset + node.nodeSize;
  });
  return { from, to, href: mark.attrs.href as string };
}

const sameList = (a: Doc, b: Doc) => a.type === list && b.type === list && a.attrs.style === b.attrs.style;

const enter = chainCommands(splitListItem(item), baseKeymap.Enter!);
const plugins = () => [
  history(),
  keymap({
    'Mod-z': undo,
    'Shift-Mod-z': redo,
    'Mod-y': redo,
    'Mod-b': toggleMark(bold),
    'Mod-i': toggleMark(italic),
    Enter: enter,
    'Shift-Enter': enter,
    Backspace: atStartOfItem,
  }),
  keymap(baseKeymap),
];

/** Backspace at the start of a list item makes it ordinary text, like in Word. */
function atStartOfItem(state: EditorState, dispatch?: EditorView['dispatch']): boolean {
  const { $from, empty } = state.selection;
  return empty && $from.parentOffset === 0 && $from.depth > 1 && liftListItem(item)(state, dispatch);
}

export function startTextEditor(place: HTMLElement, { parts, attributes, onChange, onLook }: TextEditorOptions): TextEditor {
  let now = attributes;
  let last = JSON.stringify(fromDoc(toDoc(parts)));
  const stateOf = (text: TextPart[]) => EditorState.create({ doc: toDoc(text), plugins: plugins() });

  const view = new EditorView(place, {
    state: stateOf(parts),
    attributes: () => ({ role: 'textbox', 'aria-multiline': 'true', dir: 'auto', ...now }),
    clipboardParser: new PasteParser(schema, Parser.fromSchema(schema).rules),
    dispatchTransaction(transaction) {
      view.updateState(view.state.apply(transaction));
      onLook(lookOf(view.state));
      if (!transaction.docChanged) return;
      const text = fromDoc(view.state.doc);
      // A new empty line isn't a change yet.
      if (last === (last = JSON.stringify(text))) return;
      onChange(text);
    },
  });
  onLook(lookOf(view.state));
  const run = (command: Command) => command(view.state, (transaction) => view.dispatch(transaction), view);

  return {
    set(text) {
      last = JSON.stringify(fromDoc(toDoc(text)));
      view.updateState(stateOf(text));
      onLook(lookOf(view.state));
    },
    setAttributes(attributes) {
      now = attributes;
      view.setProps({});
    },
    setKind(kind) {
      const before = lookOf(view.state).kind;
      const inList = before === 'bullet' || before === 'number';
      if (kind === 'bullet' || kind === 'number') {
        if (before === kind) run(liftListItem(item));
        else if (inList) {
          const { $from } = view.state.selection;
          view.dispatch(view.state.tr.setNodeMarkup($from.before(1), undefined, { style: kind }));
        } else {
          run(setBlockType(paragraph));
          run(autoJoin(wrapInList(list, { style: kind }), sameList));
        }
      } else {
        if (inList) run(liftListItem(item));
        run(kind === 'text' ? setBlockType(paragraph) : setBlockType(heading, { level: kind === 'heading' ? 2 : 3 }));
      }
      view.focus();
    },
    toggle(mark) {
      run(toggleMark(schema.marks[mark]));
      view.focus();
    },
    setLink(href) {
      const { state } = view;
      const { from, to, empty } = state.selection;
      const old = linkAround(state);
      const range = empty ? old : { from: Math.min(from, old?.from ?? from), to: Math.max(to, old?.to ?? to) };
      const change = state.tr;
      if (range) {
        change.removeMark(range.from, range.to, link);
        if (href !== null) change.addMark(range.from, range.to, link.create({ href }));
      } else if (href !== null) {
        change.insert(from, schema.text(href.replace(/^(?:https?:\/\/|mailto:|tel:)/, ''), [link.create({ href })]));
      }
      view.dispatch(change.scrollIntoView());
      view.focus();
    },
    focus: () => view.focus(),
    stop: () => view.destroy(),
  };
}
