/** The moment between editing and the website: what is different, and is it right? */
import { DAYS, type Address, type Block, type Image, type OpeningHours } from '@lampion-cms/core';
import { CircleAlert, CircleCheck, Send, Undo2 } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { difference, explain, inWords, labelOf, partOf, wordsOf, same, type Part } from './content.ts';
import type { Page } from './editing.ts';
import { iconOf } from './Fields.tsx';
import { PhotoView } from './Photos.tsx';
import { PreviewOr } from './Preview.tsx';
import { to } from './route.ts';
import { useSetup } from './setup.ts';
import { NotWhatWasChecked } from './store.ts';
import { clock, countryName, dateAndTime, weekday, type Texts } from './texts.ts';
import { Action, Go, Soft, Title, useName, usePage, WhenLoaded } from './ui.tsx';

interface CheckProps {
  page: Page;
  onPublished: (version: string) => void;
}
export const Check = (props: CheckProps) => (
  <WhenLoaded page={props.page}>{() => <Changes {...props} />}</WhenLoaded>
);

function Changes({ page, onPublished }: CheckProps) {
  const { t } = useSetup();
  const { changes, problems, conflicts, live, values } = usePage(page);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState('');
  const label = useName(page);
  const toFix = [
    ...page.parts
      .filter(({ path }) => conflicts.some((conflict) => conflict.path === path))
      .map((part) => ({ path: part.path, text: t.check.conflict(labelOf(t, part)) })),
    ...problems.map((problem) => ({ path: partOf(page.parts, problem)?.path, text: explain(t, page.parts, problem) })),
  ];

  const publish = async () => {
    setBusy(true);
    setFailed('');
    try {
      onPublished(await page.publish());
    } catch (error) {
      setFailed(
        error instanceof NotWhatWasChecked
          ? t.check.changedMeanwhile
          : t.check.failed,
      );
      setBusy(false);
    }
  };

  // While publishing, the changes disappear one moment before the screen closes.
  if (changes.length === 0 && !busy) {
    return (
      <>
        <div className="head">
          <Title>{t.check.nothing}</Title>
        </div>
        <p>
          <CircleCheck className="ic" aria-hidden /> {t.check.upToDate(label)}
        </p>
        <div className="acts">
          <Go kind="go" href={to.edit(page)}>
            {t.check.keepEditing}
          </Go>
          <Go href={to.overview(page)}>{t.pages.back}</Go>
        </div>
      </>
    );
  }
  return (
    <>
      <div className="head">
        <Title>{live ? t.check.title(label) : t.check.titleNew(label)}</Title>
      </div>
      <div role="alert">
        {failed && (
          <p className="fix bad err">
            <CircleAlert className="ic" aria-hidden /> {failed}
          </p>
        )}
      </div>
      {toFix.length > 0 && (
        <section className="fix bad">
          <h2>
            <CircleAlert className="ic" aria-hidden />
            {t.check.fixFirst}
          </h2>
          <ul>
            {toFix.map(({ path, text }) => (
              <li key={text}>
                <a href={to.edit(page, path)}>{text}</a>
              </li>
            ))}
          </ul>
        </section>
      )}
      <div className="sheet">
        {changes.map((part) => (
          <Change key={part.path} page={page} part={part} before={live?.[part.path]} after={values[part.path]} isNew={!live} />
        ))}
      </div>
      <div className="acts pub">
        {toFix.length === 0 && (
          <Action kind="go" icon={Send} isPending={busy} onPress={() => void publish()}>
            {busy ? t.check.publishing : t.check.publish}
          </Action>
        )}
        <Go href={to.edit(page)}>{t.check.keepEditing}</Go>
        <PreviewOr page={page} className="wide" />
      </div>
    </>
  );
}

function Change({ page, part, before, after, isNew }: { page: Page; part: Part; before: unknown; after: unknown; isNew: boolean }) {
  const { t } = useSetup();
  const Icon = iconOf(part.field);
  const [old, next] = compare(t, part, before, after, isNew);
  return (
    <section className="chg">
      <div className="lab">
        <h2>
          <Icon className="ic" aria-hidden />
          {labelOf(t, part)}
        </h2>
        {!isNew && (
          <Action kind="text" icon={Undo2} about={t.edit.undoWhat(labelOf(t, part))} onPress={() => page.undo(part.path)}>
            {t.edit.undo}
          </Action>
        )}
      </div>
      {isNew ? (
        <div className="newv">{next}</div>
      ) : (
        <dl className="ba">
          <div>
            <dt>{t.check.now}</dt>
            <dd>{old}</dd>
          </div>
          <div>
            <dt>{t.check.after}</dt>
            <dd>{next}</dd>
          </div>
        </dl>
      )}
    </section>
  );
}

const KEEP = 60;

/** Marks the words that differ and keeps the rest short. */
function texts(t: Texts, before: string, after: string): [ReactNode, ReactNode] {
  const parts = difference(before, after);
  const show = (text: string, { start, changed, end }: typeof parts.before) =>
    text.trim() === '' ? (
      <Soft>{t.check.empty}</Soft>
    ) : (
      <>
        {start.length > KEEP ? `… ${start.slice(-KEEP).replace(/^\S*\s/, '')}` : start}
        {changed.trim() ? <mark>{changed}</mark> : changed}
        {end.length > KEEP ? `${end.slice(0, KEEP).replace(/\s\S*$/, '')} …` : end}
      </>
    );
  return [show(before, parts.before), show(after, parts.after)];
}

const Lines = ({ lines }: { lines: ReactNode[] }) => (
  <ul>
    {lines.map((line, i) => (
      <li key={i}>{line}</li>
    ))}
  </ul>
);

/** How to show two versions of a part next to each other. */
export function compare(t: Texts, { field }: Part, before: unknown, after: unknown, isNew: boolean): [ReactNode, ReactNode] {
  switch (field.kind) {
    case 'text':
    case 'longText':
    case 'email':
    case 'phone':
      return isNew ? [null, String(after)] : texts(t, String(before), String(after));
    case 'dateTime': {
      const show = (value: unknown) => (typeof value === 'string' ? dateAndTime(t, value) : <Soft>{t.check.empty}</Soft>);
      return [show(before), show(after)];
    }
    case 'address': {
      const show = (value: Address | null | undefined) =>
        value ? (
          <Lines
            lines={[...value.street.split('\n'), value.postalCode, value.city, value.region, value.country && countryName(t, value.country)].filter(
              (line) => line.trim() !== '',
            )}
          />
        ) : (
          <Soft>{t.check.empty}</Soft>
        );
      return [show(before as Address | null), show(after as Address | null)];
    }
    case 'richText': {
      const [a, b] = [wordsOf((before ?? []) as Block[]), wordsOf(after as Block[])];
      if (isNew) return [null, b];
      return a === b ? [<Soft>{t.check.onlyLook}</Soft>, <Soft>{t.check.onlyLook}</Soft>] : texts(t, a, b);
    }
    case 'image': {
      const [a, b] = [before as Image | null, after as Image | null];
      const sameFile = a && b && same({ ...a, alt: '' }, { ...b, alt: '' });
      if (!sameFile) return [a ? <PhotoView image={a} /> : <Soft>{t.check.empty}</Soft>, b ? <PhotoView image={b} /> : <Soft>{t.check.empty}</Soft>];
      const [old, next] = texts(t, a.alt, b.alt);
      return [<>{t.check.photoDescription} {old}</>, <>{t.check.photoDescription} {next}</>];
    }
    case 'openingHours': {
      const [a, b] = [before as OpeningHours | undefined, after as OpeningHours];
      const days = DAYS.filter((day) => !same(a?.[day], b[day]));
      const show = (hours: OpeningHours | undefined) => (
        <Lines
          lines={days.map((day) => {
            const times = (hours?.[day] ?? []).map(({ from, to: until }) => t.check.times(clock(t, from), clock(t, until)));
            return `${weekday(t, day)}: ${new Intl.ListFormat(t.locale).format(times) || t.check.closed}`;
          })}
        />
      );
      return [show(a), show(b)];
    }
    case 'list': {
      const [a, b] = [(before ?? []) as ({ id: string } & object)[], after as ({ id: string } & object)[]];
      const text = (row: object) =>
        Object.keys(field.fields)
          .map((name) => inWords(t, field.fields[name]!, (row as Record<string, unknown>)[name]).trim() || t.check.empty.toLocaleLowerCase(t.locale))
          .join(': ');
      const changed = a.filter((row) => !b.some((other) => same(row, other)));
      const added = b.filter((row) => !a.some(({ id }) => id === row.id));
      if (isNew) return [null, <Lines lines={b.map(text)} />];
      return [
        changed.length > 0 ? <Lines lines={changed.map(text)} /> : <Soft>{t.check.notInList}</Soft>,
        <Lines
          lines={[
            ...changed.map((row) => {
              const now = b.find(({ id }) => id === row.id);
              return now ? text(now) : <><s>{text(row)}</s> {t.check.removed}</>;
            }),
            ...added.map((row) => t.check.added(text(row))),
          ]}
        />,
      ];
    }
    default: {
      const [a, b] = [inWords(t, field, before), inWords(t, field, after)];
      return isNew ? [null, b || <Soft>{t.check.empty}</Soft>] : texts(t, a, b);
    }
  }
}
