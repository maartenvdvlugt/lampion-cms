/** The input for each kind of field. */
import { currencyOf, DAYS, parseFields, slugFrom, type Address, type Block, type Day, type Download, type Field, type Image, type Link, type OpeningHours, type Price, type Related } from '@lampion-cms/core';
import { AlignLeft, Calendar, CalendarClock, Clock, Files, Hash, Image as Photo, Link2, List, ListChecks, Mail, MapPin, Paperclip, Phone, Plus, SquareCheck, Tag, TextQuote, Trash2, Type, Undo2, type LucideIcon } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Button, Checkbox, Input, NumberField, TextArea, TextField } from 'react-aria-components';
import { Blocks, Line, LinkLine } from './Blocks.tsx';
import { AddressInput, ContactInput, DateTimeInput } from './ContactFields.tsx';
import { inWords, MAX_DESCRIPTION } from './content.ts';
import { AltFields, ChooseFile, ChoosePhoto, FileLink, PhotoView } from './Photos.tsx';
import { RelatedInput } from './Related.tsx';
import { useSetup } from './setup.ts';
import { clock, weekday } from './texts.ts';
import { Action, useBin } from './ui.tsx';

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
    case 'number':
      return Hash;
    case 'price':
      return Tag;
    case 'date':
      return Calendar;
    case 'choice':
    case 'choices':
      return ListChecks;
    case 'related':
      return Files;
    case 'yesNo':
      return SquareCheck;
    case 'link':
      return Link2;
    case 'file':
      return Paperclip;
    case 'openingHours':
      return Clock;
    case 'list':
      return List;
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
  /** Another language of the website. Without it: the main one. */
  language?: string;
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
    case 'number':
      return <NumberInput {...(props as Of<'number', number | null>)} />;
    case 'price':
      return <PriceInput {...(props as Of<'price', Price | null>)} />;
    case 'yesNo':
      return (
        <Checkbox className="open" id={props.id} aria-labelledby={props.labelledBy} isSelected={props.value === true} onChange={props.onChange}>
          <span className="box" aria-hidden="true" />
          {t.field.yes}
        </Checkbox>
      );
    case 'date':
      return <DateInput {...(props as Of<'date', string | null>)} />;
    case 'choice':
      return <Choice {...(props as Of<'choice', string | null>)} />;
    case 'choices':
      return <Several {...(props as Of<'choices', string[]>)} />;
    case 'related':
      return <RelatedInput {...(props as Of<'related', Related[]>)} />;
    case 'link':
      return <LinkInput {...(props as Of<'link', Link | null>)} />;
    case 'file':
      return <FileInput {...(props as Of<'file', Download | null>)} />;
  }
}

interface AmountProps extends Pick<InputProps, 'id' | 'labelledBy' | 'describedBy' | 'invalid'> {
  value: number | null;
  currency?: string;
  onChange: (value: number | null) => void;
}
/** Reads and writes numbers the way the language does: 1,250.5 or 1.250,5. */
const Amount = ({ id, labelledBy, describedBy, invalid, value, currency, onChange }: AmountProps) => (
  <NumberField
    className="short"
    id={id}
    aria-labelledby={labelledBy}
    aria-describedby={describedBy}
    isInvalid={invalid}
    value={value ?? NaN}
    onChange={(next) => onChange(Number.isNaN(next) ? null : next)}
    formatOptions={currency ? { style: 'currency', currency } : { maximumFractionDigits: 10 }}
    isWheelDisabled
  >
    <Input className="in" />
  </NumberField>
);
const NumberInput = ({ field: _, ...props }: Of<'number', number | null>) => <Amount {...props} />;

/** A price keeps the currency it was written in, also when the config changes. */
function PriceInput({ field: _, value, onChange, language, ...props }: Of<'price', Price | null>) {
  const { config } = useSetup();
  // Another country can have its own currency. Then the old amount means nothing.
  const wanted = language && currencyOf(config, language);
  const currency = wanted ?? value?.currency ?? config.site.currency ?? 'EUR';
  return (
    <Amount
      {...props}
      currency={currency}
      value={value?.currency === currency ? value.amount : null}
      onChange={(amount) => onChange(amount === null ? null : { amount, currency })}
    />
  );
}

/** The browser has its own calendar for this, also on a phone. */
function DateInput({ id, labelledBy, describedBy, invalid, value, onChange }: Of<'date', string | null>) {
  const { t } = useSetup();
  const today = () => {
    const now = new Date();
    const two = (number: number) => String(number).padStart(2, '0');
    onChange(`${now.getFullYear()}-${two(now.getMonth() + 1)}-${two(now.getDate())}`);
  };
  return (
    <div className="line">
      <TextField
        id={id}
        type="date"
        aria-labelledby={labelledBy}
        aria-describedby={describedBy}
        isInvalid={invalid}
        value={value ?? ''}
        onChange={(date) => onChange(date || null)}
      >
        <Input className="in" />
      </TextField>
      {value === null && (
        <Action kind="text" onPress={today}>
          {t.field.today}
        </Action>
      )}
    </div>
  );
}

function Choice({ id, labelledBy, describedBy, invalid, field, value, onChange }: Of<'choice', string | null>) {
  const { t } = useSetup();
  return (
    <select
      id={id}
      aria-labelledby={labelledBy}
      aria-describedby={describedBy}
      aria-invalid={invalid}
      value={value ?? ''}
      onChange={(event) => onChange(event.target.value || null)}
    >
      <option value="">{t.field.choose}</option>
      {Object.entries(field.options).map(([name, label]) => (
        <option key={name} value={name}>
          {label}
        </option>
      ))}
    </select>
  );
}

/** All options in sight, so nobody has to know how to choose two in a list. */
function Several({ id, labelledBy, describedBy, field, value, onChange }: Of<'choices', string[]>) {
  const options = Object.entries(field.options);
  return (
    <div className="several" role="group" aria-labelledby={labelledBy} aria-describedby={describedBy}>
      {options.map(([name, label], i) => (
        <Checkbox
          key={name}
          className="open"
          {...(i === 0 && { id })}
          isSelected={value.includes(name)}
          onChange={(isChosen) => onChange(options.map(([one]) => one).filter((one) => (one === name ? isChosen : value.includes(one))))}
        >
          <span className="box" aria-hidden="true" />
          {label}
        </Checkbox>
      ))}
    </div>
  );
}

/** Without an address there is no link, so the words alone stay on the screen and aren't saved. */
function LinkInput({ id, labelledBy, value, onChange }: Of<'link', Link | null>) {
  const { t } = useSetup();
  const [label, setLabel] = useState(value?.label ?? '');
  useEffect(() => {
    if (value) setLabel(value.label);
  }, [value]);
  return (
    <div className="two" id={id} role="group" aria-labelledby={labelledBy}>
      <Line
        label={t.field.linkLabel}
        value={label}
        onChange={(next) => {
          setLabel(next);
          if (value) onChange({ ...value, label: next });
        }}
      />
      <LinkLine value={value?.href ?? null} onChange={(href) => onChange(href === null ? null : { label, href })} />
    </div>
  );
}

function FileInput({ id, labelledBy, value, onChange }: Of<'file', Download | null>) {
  const { t } = useSetup();
  const [choosing, setChoosing] = useState(false);
  return (
    <>
      {value && (
        <>
          <FileLink file={value}>{t.media.view}</FileLink>
          <Line label={t.field.fileLabel} value={value.label} onChange={(label) => onChange({ ...value, label })} />
        </>
      )}
      <div className="acts">
        <Action id={id} aboutId={labelledBy} icon={Paperclip} onPress={() => setChoosing(true)}>
          {value ? t.media.another : t.media.chooseFile}
        </Action>
        {value && (
          <Action aboutId={labelledBy} kind="text" icon={Trash2} onPress={() => onChange(null)}>
            {t.media.removeFile}
          </Action>
        )}
      </div>
      <ChooseFile isOpen={choosing} onClose={() => setChoosing(false)} onChoose={(file) => onChange(value ? { ...file, label: value.label } : file)} />
    </>
  );
}

/** The last part of the address. Only letters, numbers and dashes, so it always works in a link. */
export function SlugInput({ id, labelledBy, describedBy, invalid, value, onChange, language: other }: Of<'text', string>) {
  const { config } = useSetup();
  const language = other ?? config.site.language;
  const [typed, setTyped] = useState<string>();
  return (
    <TextField
      id={id}
      aria-labelledby={labelledBy}
      aria-describedby={describedBy}
      isInvalid={invalid}
      value={typed ?? value}
      onChange={setTyped}
      onBlur={() => {
        if (typed !== undefined && slugFrom(typed, language) !== value) onChange(slugFrom(typed, language));
        setTyped(undefined);
      }}
    >
      <Input className="in" dir="auto" autoCapitalize="none" spellCheck="false" enterKeyHint="done" />
    </TextField>
  );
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
      // The security rules refuse anything longer.
      {...(id === 'part-description-in' && { maxLength: MAX_DESCRIPTION })}
      {...((id === 'part-title-in' || id === 'part-searchTitle-in') && { maxLength: 200 })}
    >
      {field.kind === 'longText' ? <TextArea className="in" dir="auto" rows={3} /> : <Input className="in" dir="auto" enterKeyHint="done" />}
    </TextField>
  );
}

type PhotoInputProps = Pick<Of<'image', Image | null>, 'id' | 'labelledBy' | 'describedBy' | 'invalid' | 'value' | 'onChange'>;
export function PhotoInput({ id, labelledBy, describedBy, invalid, value, onChange }: PhotoInputProps) {
  const { t } = useSetup();
  const [choosing, setChoosing] = useState(false);
  return (
    <>
      {value && (
        <div className="pic">
          <PhotoView image={value} />
          <div>
            <AltFields
              id={id}
              describedBy={describedBy}
              invalid={invalid}
              alt={value.alt}
              decorative={value.decorative}
              onChange={(words) => onChange({ ...value, ...words })}
            />
          </div>
        </div>
      )}
      <div className="acts">
        <Action {...(!value && { id })} aboutId={labelledBy} icon={Photo} onPress={() => setChoosing(true)}>
          {value ? t.media.another : t.media.choosePhoto}
        </Action>
        {value && (
          <Action aboutId={labelledBy} kind="text" icon={Trash2} onPress={() => onChange(null)}>
            {t.media.removePhoto}
          </Action>
        )}
      </div>
      <ChoosePhoto isOpen={choosing} onClose={() => setChoosing(false)} onChoose={onChange} />
    </>
  );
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
  /** Short texts fit next to each other. Anything else gets a box per row. */
  const isTable = columns.every(([, inner]) => inner.kind === 'text');

  /** After the change is on the screen. */
  const focus = (selector: string) =>
    setTimeout(() => list.current?.querySelector<HTMLElement>(selector)?.focus(), 0);
  const nameOfRow = (row: Row) => columns[0] ? inWords(t, columns[0][1], row[columns[0][0]]).trim() : '';

  const add = () => {
    const row = crypto.randomUUID();
    onChange([...value, { id: row, ...parseFields(field.fields, {}).value }]);
    focus(`[data-row="${row}"] :is(input, textarea, select)`);
  };
  const remove = (row: Row) => {
    bin.remove(row);
    focus(`[data-back="${row.id}"]`);
  };
  const putBack = (gone: (typeof bin.removed)[number]) => {
    bin.putBack(gone);
    focus(`[data-row="${gone.item.id}"] :is(input, textarea, select)`);
  };

  return (
    <div ref={list} id={id} role="group" aria-labelledby={labelledBy} aria-describedby={describedBy}>
      {isTable && value.length > 0 && (
        <div className="line names" aria-hidden="true">
          {columns.map(([name, inner]) => (
            <span key={name}>{inner.label}</span>
          ))}
        </div>
      )}
      {!isTable &&
        value.map((row, i) => (
          <div className="block" key={row.id} data-row={row.id} role="group" aria-labelledby={`${id}-${row.id}-row`}>
            <div className="lab">
              <h3 id={`${id}-${row.id}-row`}>{nameOfRow(row) || t.field.row(i + 1)}</h3>
              <span className="tools">
                <Button className="i" aria-label={t.field.remove(nameOfRow(row) || t.field.row(i + 1))} onPress={() => remove(row)}>
                  <Trash2 className="ic" aria-hidden />
                </Button>
              </span>
            </div>
            {columns.map(([name, inner]) => {
              const inside = `${id}-${row.id}-${name}`;
              return (
                <div className="small" key={name}>
                  <label id={`${inside}-label`} htmlFor={inside}>
                    {inner.label}
                  </label>
                  <FieldInput
                    id={inside}
                    labelledBy={`${inside}-label`}
                    describedBy={describedBy}
                    invalid={false}
                    field={inner}
                    value={row[name]}
                    onChange={(next) => onChange(value.map((old) => (old === row ? { ...old, [name]: next } : old)))}
                  />
                </div>
              );
            })}
          </div>
        ))}
      {isTable && value.map((row, i) => (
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
