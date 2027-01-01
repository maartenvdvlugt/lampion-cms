/** Text with headings, links, lists, photos, quotes and buttons. */
import type { Block, TextPart } from '@lampion-cms/core';
import { linkFrom, startTextEditor, type BlockKind, type Look, type TextEditor } from '@lampion-cms/editor';
import { AlignLeft, ArrowDown, ArrowUp, Bold, Image as Photo, Italic, Link2, List, ListOrdered, MousePointerClick, Quote, Trash2, Undo2, type LucideIcon } from 'lucide-react';
import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { Button, Dialog, DialogTrigger, Form, Group, Input, Label, Popover, TextArea, TextField, ToggleButton, Toolbar } from 'react-aria-components';
import { same } from './content.ts';
import { PhotoInput } from './Fields.tsx';
import { useSetup } from './setup.ts';
import { Action, useBin } from './ui.tsx';

const ICONS: Record<Block['type'], LucideIcon> = { text: AlignLeft, image: Photo, quote: Quote, button: MousePointerClick };
const NEW = {
  text: (id: string): Block => ({ id, type: 'text', parts: [] }),
  image: (id: string): Block => ({ id, type: 'image', image: null, caption: '' }),
  quote: (id: string): Block => ({ id, type: 'quote', text: '', source: '' }),
  button: (id: string): Block => ({ id, type: 'button', label: '', link: null }),
};

interface BlocksProps {
  id: string;
  labelledBy: string;
  describedBy: string;
  invalid: boolean;
  value: Block[];
  onChange: (value: Block[]) => void;
}

export function Blocks({ id, labelledBy, describedBy, invalid, value, onChange }: BlocksProps) {
  const { t } = useSetup();
  const place = useRef<HTMLDivElement>(null);
  const [said, say] = useState('');
  const bin = useBin(value, onChange);
  // Someone can start typing right away. It is stored once there is something in it.
  const blocks: Block[] = value.length > 0 ? value : [NEW.text('text')];
  const plain = blocks.length === 1 && blocks[0]?.type === 'text';

  const focus = (selector: string) =>
    setTimeout(() => place.current?.querySelector<HTMLElement>(selector)?.focus(), 0);
  const change = (next: Block) => {
    const all = blocks.map((old) => (old.id === next.id ? next : old));
    const [only] = all;
    onChange(all.length === 1 && only?.type === 'text' && only.parts.length === 0 ? [] : all);
  };
  const add = (type: keyof typeof NEW) => {
    const block = NEW[type](crypto.randomUUID());
    // `value`, not `blocks`: an empty text at the top is of no use once there is something else.
    onChange([...value, block]);
    focus(`[data-block="${block.id}"] :is([role="textbox"], textarea, input, .btn)`);
  };
  const move = (from: number, step: -1 | 1) => {
    const block = blocks[from];
    if (!block) return;
    const to = from + step;
    onChange(blocks.toSpliced(from, 1).toSpliced(to, 0, block));
    say(t.block.moved(t.block.name[block.type], to + 1, blocks.length));
    const edge = to === 0 ? 'down' : to === blocks.length - 1 ? 'up' : step === 1 ? 'down' : 'up';
    focus(`[data-block="${block.id}"] [data-move="${edge}"]`);
  };

  return (
    <div ref={place} id={id} role="group" aria-labelledby={labelledBy} aria-describedby={describedBy}>
      {blocks.map((block, i) => {
        const Icon = ICONS[block.type];
        const name = t.block.name[block.type];
        const nth = t.block.nth(name, i + 1);
        return (
          <section className={plain ? '' : 'block'} key={block.id} data-block={block.id} aria-label={plain ? undefined : nth}>
            {!plain && (
              <div className="lab">
                <h3>
                  <Icon className="ic" aria-hidden />
                  {name}
                </h3>
                <span className="tools">
                  {i > 0 && (
                    <Button className="i" data-move="up" aria-label={t.block.up(nth)} onPress={() => move(i, -1)}>
                      <ArrowUp className="ic" aria-hidden />
                    </Button>
                  )}
                  {i < blocks.length - 1 && (
                    <Button className="i" data-move="down" aria-label={t.block.down(nth)} onPress={() => move(i, 1)}>
                      <ArrowDown className="ic" aria-hidden />
                    </Button>
                  )}
                  <Button
                    className="i"
                    aria-label={t.field.remove(nth)}
                    onPress={() => {
                      bin.remove(block);
                      focus(`[data-back="${block.id}"]`);
                    }}
                  >
                    <Trash2 className="ic" aria-hidden />
                  </Button>
                </span>
              </div>
            )}
            {block.type === 'text' && (
              <Words
                parts={block.parts}
                attributes={{
                  'aria-labelledby': labelledBy,
                  'aria-describedby': describedBy,
                  ...(invalid && { 'aria-invalid': 'true' }),
                }}
                onChange={(parts) => change({ ...block, parts })}
              />
            )}
            {block.type === 'quote' && (
              <>
                <Line label={t.block.quote} value={block.text} long onChange={(text) => change({ ...block, text })} />
                <Line label={t.block.source} value={block.source} onChange={(source) => change({ ...block, source })} />
              </>
            )}
            {block.type === 'button' && (
              <div className="two">
                <Line label={t.block.label} value={block.label} onChange={(label) => change({ ...block, label })} />
                <LinkLine value={block.link} onChange={(link) => change({ ...block, link })} />
              </div>
            )}
            {block.type === 'image' && (
              <>
                <PhotoInput
                  id={`${id}-${block.id}`}
                  labelledBy={labelledBy}
                  describedBy={describedBy}
                  invalid={false}
                  value={block.image}
                  onChange={(image) => change({ ...block, image })}
                />
                {block.image && <Line label={t.block.caption} value={block.caption} onChange={(caption) => change({ ...block, caption })} />}
              </>
            )}
          </section>
        );
      })}
      {bin.removed.map((gone) => {
        const name = t.block.name[gone.item.type];
        return (
          <div className="gone" key={gone.item.id}>
            <span className="soft">{t.field.removed(name)}</span>
            <Action
              kind="text"
              icon={Undo2}
              about={name}
              data-back={gone.item.id}
              onPress={() => {
                bin.putBack(gone);
                focus(`[data-block="${gone.item.id}"] button`);
              }}
            >
              {t.field.putBack}
            </Action>
          </div>
        );
      })}
      <div className="acts adds" role="group" aria-label={t.block.add}>
        {(Object.keys(NEW) as (keyof typeof NEW)[])
          .filter((type) => type !== 'text' || blocks.at(-1)?.type !== 'text')
          .map((type) => (
            <Action key={type} icon={ICONS[type]} onPress={() => add(type)}>
              {t.block.addOne[type]}
            </Action>
          ))}
      </div>
      <p className="hide" role="status">
        {said}
      </p>
    </div>
  );
}

interface LineProps {
  label: string;
  value: string;
  long?: boolean;
  onChange: (value: string) => void;
}
export const Line = ({ label, value, long, onChange }: LineProps) => (
  <TextField className="small" value={value} onChange={onChange}>
    <Label>{label}</Label>
    {long ? <TextArea className="in" dir="auto" rows={2} /> : <Input className="in" dir="auto" />}
  </TextField>
);

/** Keeps what someone types, and only passes on a link that works. */
export function LinkLine({ value, onChange, autoFocus = false }: { value: string | null; onChange: (link: string | null) => void; autoFocus?: boolean }) {
  const { t } = useSetup();
  const problem = useId();
  const [typed, setTyped] = useState(value ?? '');
  const [left, setLeft] = useState(false);
  // Changed by something else, such as an undo.
  const sent = useRef(value);
  useEffect(() => {
    if (value === sent.current) return;
    sent.current = value;
    setTyped(value ?? '');
  }, [value]);
  const wrong = left && typed.trim() !== '' && linkFrom(typed) === null;
  return (
    <div className="small">
      <TextField
        value={typed}
        autoFocus={autoFocus}
        isInvalid={wrong}
        aria-describedby={problem}
        inputMode="url"
        onBlur={() => setLeft(true)}
        onChange={(text) => {
          setTyped(text);
          const link = linkFrom(text);
          if (link === sent.current) return;
          sent.current = link;
          onChange(link);
        }}
      >
        <Label>{t.block.link}</Label>
        <Input className="in" dir="ltr" autoCapitalize="none" autoCorrect="off" spellCheck="false" placeholder={t.block.linkExample} />
      </TextField>
      <p id={problem} className="err" role="status">
        {wrong && t.block.badLink}
      </p>
    </div>
  );
}

const START: Look = { kind: 'text', bold: false, italic: false, link: null };

interface WordsProps {
  parts: TextPart[];
  attributes: Record<string, string>;
  onChange: (parts: TextPart[]) => void;
}
/** The editor keeps its own text while someone types. React only puts in a text that came from elsewhere. */
function Words({ parts, attributes, onChange }: WordsProps) {
  const { t } = useSetup();
  const place = useRef<HTMLDivElement>(null);
  const editor = useRef<TextEditor>(null);
  const known = useRef(parts);
  const tell = useRef(onChange);
  const [look, setLook] = useState(START);
  useEffect(() => {
    tell.current = onChange;
  });
  useEffect(() => {
    const started = startTextEditor(place.current!, {
      parts: known.current,
      attributes,
      onLook: (next) => setLook((old) => (same(old, next) ? old : next)),
      onChange: (next) => {
        known.current = next;
        tell.current(next);
      },
    });
    editor.current = started;
    return () => started.stop();
    // Only once. What changes later goes through the two effects below.
  }, []);
  useEffect(() => {
    if (same(parts, known.current)) return;
    known.current = parts;
    editor.current?.set(parts);
  }, [parts]);
  const described = JSON.stringify(attributes);
  useEffect(() => editor.current?.setAttributes(JSON.parse(described)), [described]);

  const Mark = ({ kind, icon: Icon, label }: { kind: 'bold' | 'italic'; icon: LucideIcon; label: string }) => (
    <ToggleButton className="i" aria-label={label} isSelected={look[kind]} onChange={() => editor.current?.toggle(kind)}>
      <Icon className="ic" aria-hidden />
    </ToggleButton>
  );
  const Listed = ({ kind, icon: Icon, label }: { kind: 'bullet' | 'number'; icon: LucideIcon; label: string }) => (
    <ToggleButton className="i" aria-label={label} isSelected={look.kind === kind} onChange={() => editor.current?.setKind(kind)}>
      <Icon className="ic" aria-hidden />
    </ToggleButton>
  );
  return (
    <div className="words">
      <Toolbar className="bar2" aria-label={t.block.look}>
        <select
          aria-label={t.block.kind}
          value={look.kind === 'bullet' || look.kind === 'number' ? 'text' : look.kind}
          onChange={(event) => editor.current?.setKind(event.target.value as BlockKind)}
        >
          <option value="text">{t.block.name.text}</option>
          <option value="heading">{t.block.heading}</option>
          <option value="small-heading">{t.block.smallHeading}</option>
        </select>
        <Group className="tools">
          {Mark({ kind: 'bold', icon: Bold, label: t.block.bold })}
          {Mark({ kind: 'italic', icon: Italic, label: t.block.italic })}
          <LinkButton look={look} onLink={(href) => editor.current?.setLink(href)} />
        </Group>
        <Group className="tools">
          {Listed({ kind: 'bullet', icon: List, label: t.block.bullets })}
          {Listed({ kind: 'number', icon: ListOrdered, label: t.block.numbers })}
        </Group>
      </Toolbar>
      <div ref={place} className="typing" />
    </div>
  );
}

function LinkButton({ look, onLink }: { look: Look; onLink: (href: string | null) => void }): ReactNode {
  const { t } = useSetup();
  const [open, setOpen] = useState(false);
  const [link, setLink] = useState<string | null>(null);
  const done = (href: string | null) => {
    setOpen(false);
    // After the window has given the focus back to its button.
    setTimeout(() => onLink(href), 50);
  };
  return (
    <DialogTrigger
      isOpen={open}
      onOpenChange={(next) => {
        setLink(look.link);
        setOpen(next);
      }}
    >
      <Button className="i" aria-label={look.link === null ? t.block.link : t.block.changeLink} data-selected={look.link !== null || undefined}>
        <Link2 className="ic" aria-hidden />
      </Button>
      <Popover className="card" placement="bottom start">
        <Dialog aria-label={t.block.link}>
          <Form
            onSubmit={(event) => {
              event.preventDefault();
              if (link !== null) done(link);
            }}
          >
            <LinkLine value={look.link} onChange={setLink} autoFocus />
            <div className="acts">
              <Action kind="go" type="submit" isDisabled={link === null}>
                {t.block.saveLink}
              </Action>
              {look.link !== null && <Action onPress={() => done(null)}>{t.block.removeLink}</Action>}
            </div>
          </Form>
        </Dialog>
      </Popover>
    </DialogTrigger>
  );
}
