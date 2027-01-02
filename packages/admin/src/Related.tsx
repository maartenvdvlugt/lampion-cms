/** Choosing other pages and items, such as related news. Only where they are is stored, not their words. */
import { MAX_RELATED, type Field, type Related } from '@lampion-cms/core';
import { ArrowDown, ArrowUp, FileText, Link as Chain, Search, Trash2, X } from 'lucide-react';
import { createContext, useContext, useEffect, useId, useReducer, useRef, useState, type ReactNode } from 'react';
import { Button, Checkbox, Dialog, Heading, Input, Modal, ModalOverlay, TextField } from 'react-aria-components';
import { isFixed } from './content.ts';
import type { Desk } from './desk.ts';
import { useSetup } from './setup.ts';
import { Action, Loading, Soft } from './ui.tsx';

const DeskContext = createContext<Desk | null>(null);
export const DeskProvider = DeskContext.Provider;
/** The page or item that is open. It can't point to itself. */
const OpenContext = createContext<{ id: string; audience: string }>({ id: '', audience: 'public' });
export const OpenProvider = OpenContext.Provider;

interface Option extends Related {
  title: string;
  isLive: boolean;
  /** Only for members, on a page for everyone. */
  isClosed: boolean;
  inBin: boolean;
}

/** Everything of these types. Follows the database, so a new title shows right away. */
function useOptions(types: readonly string[]): { loaded: boolean; options: Option[] } {
  const { config, t } = useSetup();
  const desk = useContext(DeskContext);
  const { audience } = useContext(OpenContext);
  const [, again] = useReducer((count: number) => count + 1, 0);
  const wanted = types.join(' ');
  const pages = desk?.pages.filter(({ type }) => types.includes(type)) ?? [];
  const lists = desk?.lists.filter(({ type }) => types.includes(type)) ?? [];
  useEffect(() => {
    if (!desk) return;
    const stop = desk.subscribe(again);
    desk.watch(...pages, ...lists);
    again();
    return stop;
  }, [desk, wanted]);
  const isClosed = (other: unknown) => audience === 'public' && other !== undefined && other !== 'public';
  return {
    loaded: pages.every(({ state }) => state.loaded) && lists.every((list) => list.getState().loaded),
    options: types.flatMap((type) => {
      const known = config.types[type];
      const page = pages.find((one) => one.type === type);
      if (page) {
        const { values, live, inBin } = page.state;
        return [{ type, id: page.id, title: String(values.title ?? '').trim() || (known?.label ?? type), isLive: live !== null, isClosed: isClosed(live?.audience), inBin }];
      }
      const list = lists.find((one) => one.type === type)?.getState();
      const option = (inBin: boolean) => ({ id, title, live }: NonNullable<typeof list>['rows'][number]): Option => ({
        type, id, title: title.trim() || t.lists.untitled(known?.itemLabel), isLive: live !== null, isClosed: isClosed(live?.audience), inBin,
      });
      return list ? [...list.rows.map(option(false)), ...list.bin.map(option(true))] : [];
    }),
  };
}

const isSame = (a: Related) => (b: Related) => a.type === b.type && a.id === b.id;

/** The names of what was chosen, for comparing two versions. */
export function RelatedNames({ field, value }: { field: Extract<Field, { kind: 'related' }>; value: readonly Related[] }) {
  const { t } = useSetup();
  const { loaded, options } = useOptions(field.to);
  if (value.length === 0) return <Soft>{t.check.empty}</Soft>;
  return <ul>{value.map((one) => <li key={one.id}>{options.find(isSame(one))?.title ?? (loaded ? t.field.gone : t.loading)}</li>)}</ul>;
}

interface RelatedInputProps {
  id: string;
  labelledBy: string;
  describedBy: string;
  field: Extract<Field, { kind: 'related' }>;
  value: readonly Related[];
  onChange: (value: Related[]) => void;
}
export function RelatedInput({ id, labelledBy, describedBy, field, value, onChange }: RelatedInputProps) {
  const { t } = useSetup();
  const { loaded, options } = useOptions(field.to);
  const [choosing, setChoosing] = useState(false);
  const [said, say] = useState('');
  const place = useRef<HTMLDivElement>(null);
  const max = field.max ?? MAX_RELATED;
  const titleOf = (one: Related) => options.find(isSame(one))?.title ?? (loaded ? t.field.gone : t.loading);
  /** After the change is on the screen. */
  const focus = (selector: string) => setTimeout(() => place.current?.querySelector<HTMLElement>(selector)?.focus(), 0);

  const move = (from: number, step: -1 | 1) => {
    const one = value[from]!;
    const now = from + step;
    onChange([...value].toSpliced(from, 1).toSpliced(now, 0, one));
    say(t.lists.moved(titleOf(one), now + 1, value.length));
    const next = now === 0 ? 'down' : now === value.length - 1 ? 'up' : step === 1 ? 'down' : 'up';
    focus(`[data-one="${one.id}"] [data-move="${next}"]`);
  };
  const remove = (one: Related) => {
    onChange(value.filter((other) => other !== one));
    say(t.field.removed(titleOf(one)));
    focus('.acts button');
  };
  const notes = (one: Related): ReactNode => {
    const option = options.find(isSame(one));
    if (!loaded || (option?.isLive && !option.isClosed)) return null;
    return <span className="tag">{option?.isLive ? t.edit.audiences.members : t.status.off}</span>;
  };
  return (
    <div ref={place} role="group" aria-labelledby={labelledBy} aria-describedby={describedBy}>
      {value.length > 0 && (
        <ul className="chosen">
          {value.map((one, i) => (
            <li key={one.id} data-one={one.id}>
              <FileText className="ic" aria-hidden />
              <span className="titled">
                <span className="name" dir="auto">{titleOf(one)}</span>
                {notes(one)}
              </span>
              <span className="tools">
                {value.length > 1 && (
                  <>
                    <Button className="i" data-move="up" aria-label={t.block.up(titleOf(one))} isDisabled={i === 0} onPress={() => move(i, -1)}>
                      <ArrowUp className="ic" aria-hidden />
                    </Button>
                    <Button className="i" data-move="down" aria-label={t.block.down(titleOf(one))} isDisabled={i === value.length - 1} onPress={() => move(i, 1)}>
                      <ArrowDown className="ic" aria-hidden />
                    </Button>
                  </>
                )}
                <Button className="i" aria-label={t.field.remove(titleOf(one))} onPress={() => remove(one)}>
                  <Trash2 className="ic" aria-hidden />
                </Button>
              </span>
            </li>
          ))}
        </ul>
      )}
      <div className="acts">
        <Action id={id} aboutId={labelledBy} icon={Chain} onPress={() => setChoosing(true)}>
          {t.field.choose}
        </Action>
      </div>
      <p className="hide" role="status">{said}</p>
      <ModalOverlay className="over" isOpen={choosing} onOpenChange={setChoosing} isDismissable>
        <Modal className="modal">
          <Dialog>
            <Choices field={field} value={value} max={max} onChange={onChange} onClose={() => setChoosing(false)} />
          </Dialog>
        </Modal>
      </ModalOverlay>
    </div>
  );
}

/** From this many, a field to look for one. */
const MANY = 8;
const plain = (text: string) => text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

interface ChoicesProps extends Pick<RelatedInputProps, 'field' | 'value' | 'onChange'> {
  max: number;
  onClose: () => void;
}
function Choices({ field, value, max, onChange, onClose }: ChoicesProps) {
  const { config, t } = useSetup();
  const { id: open } = useContext(OpenContext);
  const { loaded, options } = useOptions(field.to);
  const [wanted, setWanted] = useState('');
  const name = useId();
  const all = options.filter(({ id, inBin }) => !inBin && id !== open);
  const shown = all.filter(({ title }) => plain(title).includes(plain(wanted.trim())));
  const isFull = max > 1 && value.length >= max;
  const choose = (one: Option, isChosen: boolean) => {
    const rest = value.filter((other) => !isSame(one)(other));
    const added = { type: one.type, id: one.id };
    onChange(!isChosen ? rest : max === 1 ? [added] : [...rest, added]);
    if (isChosen && max === 1) onClose();
  };
  return (
    <>
      <div className="head">
        <Heading slot="title">{field.label}</Heading>
        <Button className="i" aria-label={t.close} onPress={onClose}>
          <X className="ic" aria-hidden />
        </Button>
      </div>
      {!loaded && <Loading />}
      {all.length > MANY && (
        <TextField className="find" aria-label={t.field.find} value={wanted} onChange={setWanted}>
          <Search className="ic" aria-hidden />
          <Input className="in" dir="auto" placeholder={t.field.find} enterKeyHint="search" />
        </TextField>
      )}
      {isFull && <p className="soft" role="status">{t.field.full(max)}</p>}
      {field.to.map((type) => {
        const ofType = shown.filter((one) => one.type === type);
        if (ofType.length === 0) return null;
        const isOnlyPage = ofType.length === 1 && isFixed(ofType[0]!);
        return (
          <div key={type} className="from" role="group" {...(field.to.length > 1 && !isOnlyPage && { 'aria-labelledby': `${name}-${type}` })}>
            {field.to.length > 1 && !isOnlyPage && <h3 id={`${name}-${type}`}>{config.types[type]?.label}</h3>}
            {ofType.map((one) => {
              const isChosen = value.some(isSame(one));
              return (
                <Checkbox key={one.id} className="open" isSelected={isChosen} isDisabled={isFull && !isChosen} onChange={(next) => choose(one, next)}>
                  <span className="box" aria-hidden="true" />
                  <span className="titled">
                    <span dir="auto">{one.title}</span>
                    {(!one.isLive || one.isClosed) && <span className="tag">{one.isLive ? t.edit.audiences.members : t.status.off}</span>}
                  </span>
                </Checkbox>
              );
            })}
          </div>
        );
      })}
      {loaded && shown.length === 0 && <p className="soft">{t.field.nothing}</p>}
      {max > 1 && (
        <div className="acts">
          <Action kind="go" onPress={onClose}>{t.field.done}</Action>
        </div>
      )}
    </>
  );
}
