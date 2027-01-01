/** The input for each kind of field. */
import { DAYS, parseFields, type Address, type Block, type Day, type Field, type Image, type OpeningHours } from '@lampion-cms/core';
import { AlignLeft, CalendarClock, Clock, FileQuestion, Image as Photo, List, Mail, MapPin, Phone, Plus, TextQuote, Trash2, Type, Undo2, type LucideIcon } from 'lucide-react';
import { useRef } from 'react';
import { Button, Checkbox, Input, TextArea, TextField } from 'react-aria-components';
import { Blocks } from './Blocks.tsx';
import { AddressInput, ContactInput, DateTimeInput } from './ContactFields.tsx';
import { MAX_DESCRIPTION } from './content.ts';
import { useSetup } from './setup.ts';
import { clock, weekday } from './texts.ts';
import { Action, Explain, useBin } from './ui.tsx';

export function iconOf(field: Field): LucideIcon {
  switch (field.kind) {
    case 'text':
      return Type;
    case 'email':
      return Mail;
    case 'phone':
      return Phone;
    case 'address':
      return MapPin;
    case 'dateTime':
      return CalendarClock;
    case 'longText':
      return AlignLeft;
    case 'image':
      return Photo;
    case 'richText':
      return TextQuote;
    case 'openingHours':
      return Clock;
    case 'list':
      return List;
    default:
      return FileQuestion;
  }
}

interface InputProps<F = Field, V = unknown> {
  id: string;
  labelledBy: string;
  describedBy: string;
  invalid: boolean;
  field: F;
  value: V;
  onChange: (value: V) => void;
}
type Of<K extends Field['kind'], V> = InputProps<Extract<Field, { kind: K }>, V>;

/** `value` comes from `valuesOf`, so it always has the right kind for the field. */
export function FieldInput(props: InputProps) {
  const { t } = useSetup();
  switch (props.field.kind) {
    case 'text':
    case 'longText':
      return <Words {...(props as Of<'text' | 'longText', string>)} />;
    case 'email':
    case 'phone':
      return <ContactInput kind={props.field.kind} {...(props as InputProps<Field, string>)} />;
    case 'address':
      return <AddressInput {...(props as InputProps<Field, Address | null>)} />;
    case 'dateTime':
      return <DateTimeInput {...(props as InputProps<Field, string | null>)} />;
    case 'richText':
      return <Blocks {...(props as Of<'richText', Block[]>)} />;
    case 'image':
      return <PhotoInput {...(props as Of<'image', Image | null>)} />;
    case 'openingHours':
      return <Hours {...(props as Of<'openingHours', OpeningHours>)} />;
    case 'list':
      return <Rows {...(props as Of<'list', Row[]>)} />;
    default:
      return <p className="soft">{t.field.notYet}</p>;
  }
}

function Words({ id, labelledBy, describedBy, invalid, field, value, onChange }: Of<'text' | 'longText', string>) {
  return (
    <TextField
      id={id}
      aria-labelledby={labelledBy}
      aria-describedby={describedBy}
      isInvalid={invalid}
      value={value}
      onChange={onChange}
      {...(id === 'part-description-in' && { maxLength: MAX_DESCRIPTION })}
    >
      {field.kind === 'longText' ? <TextArea className="in" dir="auto" rows={3} /> : <Input className="in" dir="auto" enterKeyHint="done" />}
    </TextField>
  );
}

type PhotoInputProps = Pick<Of<'image', Image | null>, 'id' | 'describedBy' | 'invalid' | 'value' | 'onChange'>;
export function PhotoInput({ id, describedBy, invalid, value, onChange }: PhotoInputProps) {
  const { t } = useSetup();
  if (value === null) return <p className="soft">{t.field.noPhoto}</p>;
  return (
    <div className="pic">
      <PhotoView image={value} />
      <div>
        <div className="lab">
          <label id={`${id}-label`} htmlFor={id}>
            {t.field.photo}
          </label>
          <Explain about={t.field.photo}>{t.field.photoHint}</Explain>
        </div>
        <TextField
          id={id}
          aria-labelledby={`${id}-label`}
          aria-describedby={describedBy}
          isInvalid={invalid}
          value={value.alt}
          onChange={(alt) => onChange({ ...value, alt })}
        >
          <TextArea className="in" dir="auto" rows={2} />
        </TextField>
      </div>
    </div>
  );
}

export function PhotoView({ image }: { image: Image }) {
  const { website, t } = useSetup();
  const alt = image.alt || t.field.photoUnknown;
  // Uploaded photos come with the Media screen.
  if (image.source === 'upload') return <p className="soft">{alt}</p>;
  return <img src={new URL(image.address, website).href} alt={alt} />;
}

const QUARTERS = Array.from({ length: 96 }, (_, i) => `${String(Math.floor(i / 4)).padStart(2, '0')}:${String((i % 4) * 15).padStart(2, '0')}`);

function Hours({ labelledBy, describedBy, field, value, onChange }: Of<'openingHours', OpeningHours>) {
  const { t } = useSetup();
  // Closing a day by mistake and opening it again brings its times back.
  const before = useRef<Partial<OpeningHours>>({});
  // The content model decides what is wrong, so there is no second rule here.
  const { problems } = parseFields({ hours: field }, { hours: value }, '');
  const isWrong = (day: Day, i: number) => problems.some(({ path }) => path.endsWith(`.${day}.${i}`));
  const set = (day: Day, times: OpeningHours[Day]) => onChange({ ...value, [day]: times });
  const toggle = (day: Day, open: boolean) => {
    if (!open) before.current[day] = value[day];
    set(day, open ? (before.current[day] ?? [{ from: '09:00', to: '17:00' }]) : []);
  };
  return (
    <div role="group" aria-labelledby={labelledBy} aria-describedby={describedBy}>
      {DAYS.map((day) => (
        <div className="day" key={day}>
          <b aria-hidden="true">
            <span className="long">{weekday(t, day)}</span>
            <span className="short">{weekday(t, day, 'short')}</span>
          </b>
          <Checkbox className="open" isSelected={value[day].length > 0} onChange={(open) => toggle(day, open)}>
            <span className="box" aria-hidden="true" />
            <span className="hide">{weekday(t, day)}: </span>
            <span className="word">{t.field.open}</span>
          </Checkbox>
          <div className="times">
            {value[day].length === 0 && <span className="soft">{t.field.closed}</span>}
            {value[day].map((time, i) => (
              <span className="time" key={i}>
                {(['from', 'to'] as const).map((side) => (
                  <span key={side} className="time">
                    {side === 'to' && <span>{t.field.until}</span>}
                    <select
                      aria-label={(side === 'from' ? t.field.opensAt : t.field.closesAt)(weekday(t, day))}
                      aria-invalid={isWrong(day, i)}
                      value={time[side]}
                      onChange={(event) =>
                        set(day, value[day].map((old, n) => (n === i ? { ...old, [side]: event.target.value } : old)))
                      }
                    >
                      {[...new Set([...QUARTERS, time[side]])].sort().map((quarter) => (
                        <option key={quarter} value={quarter}>
                          {clock(t, quarter)}
                        </option>
                      ))}
                    </select>
                  </span>
                ))}
                {time.to < time.from && !isWrong(day, i) && <span className="soft">{t.field.nextDay}</span>}
              </span>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}

type Row = { id: string } & Record<string, unknown>;

function Rows({ id, labelledBy, describedBy, field, value, onChange }: Of<'list', Row[]>) {
  const { t } = useSetup();
  const bin = useBin(value, onChange);
  const list = useRef<HTMLDivElement>(null);
  const columns = Object.entries(field.fields);
  const words = columns.every(([, inner]) => inner.kind === 'text');
  if (!words) return <p className="soft">{t.field.notYet}</p>;

  /** After the change is on the screen. */
  const focus = (selector: string) =>
    setTimeout(() => list.current?.querySelector<HTMLElement>(selector)?.focus(), 0);
  const nameOfRow = (row: Row) => String(row[columns[0]?.[0] ?? ''] ?? '').trim();

  const add = () => {
    const row = crypto.randomUUID();
    onChange([...value, { id: row, ...Object.fromEntries(columns.map(([name]) => [name, ''])) }]);
    focus(`[data-row="${row}"] input`);
  };
  const remove = (row: Row) => {
    bin.remove(row);
    focus(`[data-back="${row.id}"]`);
  };
  const putBack = (gone: (typeof bin.removed)[number]) => {
    bin.putBack(gone);
    focus(`[data-row="${gone.item.id}"] input`);
  };

  return (
    <div ref={list} id={id} role="group" aria-labelledby={labelledBy} aria-describedby={describedBy}>
      {value.length > 0 && (
        <div className="line names" aria-hidden="true">
          {columns.map(([name, inner]) => (
            <span key={name}>{inner.label}</span>
          ))}
        </div>
      )}
      {value.map((row, i) => (
        <div className="line" key={row.id} data-row={row.id}>
          {columns.map(([name, inner]) => (
            <TextField
              key={name}
              aria-label={t.field.inRow(inner.label, i + 1)}
              value={String(row[name])}
              onChange={(text) => onChange(value.map((old) => (old === row ? { ...old, [name]: text } : old)))}
            >
              <Input className="in" dir="auto" />
            </TextField>
          ))}
          <Button className="i" aria-label={t.field.remove(nameOfRow(row) || t.field.row(i + 1))} onPress={() => remove(row)}>
            <Trash2 className="ic" aria-hidden />
          </Button>
        </div>
      ))}
      {bin.removed.map((gone) => (
        <div className="gone" key={gone.item.id}>
          <span className="soft">{t.field.removed(nameOfRow(gone.item) || t.field.emptyRow)}</span>
          <Action kind="text" icon={Undo2} about={nameOfRow(gone.item)} data-back={gone.item.id} onPress={() => putBack(gone)}>
            {t.field.putBack}
          </Action>
        </div>
      ))}
      <Action icon={Plus} onPress={add}>
        {t.field.add(field.itemLabel)}
      </Action>
    </div>
  );
}
