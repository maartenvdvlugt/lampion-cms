/** The moment between editing and the website: what is different, and is it right? */
import { DAYS, type Image, type OpeningHours } from '@lampion-cms/core';
import { CircleAlert, CircleCheck, Send, Undo2 } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { difference, explain, partOf, same, type Part } from './content.ts';
import type { Page } from './editing.ts';
import { iconOf, PhotoView } from './Fields.tsx';
import { PreviewOr } from './Preview.tsx';
import { to } from './route.ts';
import { useSetup } from './setup.ts';
import { NotWhatWasChecked } from './store.ts';
import { Action, Go, Soft, Title, usePage, WhenLoaded } from './ui.tsx';

interface CheckProps {
  page: Page;
  onPublished: (version: string) => void;
}
export const Check = (props: CheckProps) => (
  <WhenLoaded page={props.page}>{() => <Changes {...props} />}</WhenLoaded>
);

function Changes({ page, onPublished }: CheckProps) {
  const { config } = useSetup();
  const { changes, problems, conflicts, live, values } = usePage(page);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState('');
  const label = config.types[page.name]?.label ?? page.name;
  const toFix = [
    ...conflicts.map(({ path }) => ({
      path,
      text: `Someone else changed ${page.parts.find((part) => part.path === path)?.field.label} too. Choose which one to keep.`,
    })),
    ...problems.map((problem) => ({ path: partOf(page.parts, problem)?.path, text: explain(page.parts, problem) })),
  ];

  const publish = async () => {
    setBusy(true);
    setFailed('');
    try {
      onPublished(await page.publish());
    } catch (error) {
      setFailed(
        error instanceof NotWhatWasChecked
          ? 'Someone else just changed this page. Check it again below.'
          : 'Publishing didn’t work. Your changes are still here. Check your connection and try again.',
      );
      setBusy(false);
    }
  };

  // While publishing, the changes disappear one moment before the screen closes.
  if (changes.length === 0 && !busy) {
    return (
      <>
        <div className="head">
          <Title>Nothing to publish</Title>
        </div>
        <p>
          <CircleCheck className="ic" aria-hidden /> {label} on your website is up to date.
        </p>
        <div className="acts">
          <Go kind="go" href={to.edit(page.name)}>
            Keep editing
          </Go>
          <Go href={to.pages}>All pages</Go>
        </div>
      </>
    );
  }
  return (
    <>
      <div className="head">
        <Title>{live ? `Check your changes to ${label}` : `Check ${label}`}</Title>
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
            Fix this first
          </h2>
          <ul>
            {toFix.map(({ path, text }) => (
              <li key={text}>
                <a href={to.edit(page.name, path)}>{text}</a>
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
            {busy ? 'Publishing…' : 'Publish'}
          </Action>
        )}
        <Go href={to.edit(page.name)}>Keep editing</Go>
        <PreviewOr page={page} className="wide" />
      </div>
    </>
  );
}

function Change({ page, part, before, after, isNew }: { page: Page; part: Part; before: unknown; after: unknown; isNew: boolean }) {
  const Icon = iconOf(part.field);
  const [old, next] = compare(part, before, after, isNew);
  return (
    <section className="chg">
      <div className="lab">
        <h2>
          <Icon className="ic" aria-hidden />
          {part.field.label}
        </h2>
        {!isNew && (
          <Action kind="text" icon={Undo2} about={`changes to ${part.field.label}`} onPress={() => page.undo(part.path)}>
            Undo
          </Action>
        )}
      </div>
      {isNew ? (
        <div className="newv">{next}</div>
      ) : (
        <dl className="ba">
          <div>
            <dt>Now</dt>
            <dd>{old}</dd>
          </div>
          <div>
            <dt>After publishing</dt>
            <dd>{next}</dd>
          </div>
        </dl>
      )}
    </section>
  );
}

const Empty = () => <Soft>Empty</Soft>;
const KEEP = 60;

/** Marks the words that differ and keeps the rest short. */
function texts(before: string, after: string): [ReactNode, ReactNode] {
  const parts = difference(before, after);
  const show = (text: string, { start, changed, end }: typeof parts.before) =>
    text.trim() === '' ? (
      <Empty />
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
export function compare({ field }: Part, before: unknown, after: unknown, isNew: boolean): [ReactNode, ReactNode] {
  switch (field.kind) {
    case 'text':
    case 'longText':
      return isNew ? [null, String(after)] : texts(String(before), String(after));
    case 'image': {
      const [a, b] = [before as Image | null, after as Image | null];
      const sameFile = a && b && same({ ...a, alt: '' }, { ...b, alt: '' });
      if (!sameFile) return [a ? <PhotoView image={a} /> : <Empty />, b ? <PhotoView image={b} /> : <Empty />];
      const [old, next] = texts(a.alt, b.alt);
      return [<>Description: {old}</>, <>Description: {next}</>];
    }
    case 'openingHours': {
      const [a, b] = [before as OpeningHours | undefined, after as OpeningHours];
      const days = DAYS.filter((day) => !same(a?.[day], b[day]));
      const show = (hours: OpeningHours | undefined) => (
        <Lines
          lines={days.map((day) => {
            const times = (hours?.[day] ?? []).map(({ from, to: until }) => `${from} to ${until}`);
            return `${day[0]?.toUpperCase()}${day.slice(1)}: ${times.join(' and ') || 'closed'}`;
          })}
        />
      );
      return [show(a), show(b)];
    }
    case 'list': {
      const [a, b] = [(before ?? []) as ({ id: string } & object)[], after as ({ id: string } & object)[]];
      const text = (row: object) =>
        Object.keys(field.fields)
          .map((name) => String((row as Record<string, unknown>)[name] ?? '').trim() || 'empty')
          .join(': ');
      const changed = a.filter((row) => !b.some((other) => same(row, other)));
      const added = b.filter((row) => !a.some(({ id }) => id === row.id));
      if (isNew) return [null, <Lines lines={b.map(text)} />];
      return [
        changed.length > 0 ? <Lines lines={changed.map(text)} /> : <Soft>Not in the list</Soft>,
        <Lines
          lines={[
            ...changed.map((row) => {
              const now = b.find(({ id }) => id === row.id);
              return now ? text(now) : <><s>{text(row)}</s> removed</>;
            }),
            ...added.map((row) => `New: ${text(row)}`),
          ]}
        />,
      ];
    }
    default:
      return [<Soft>Changed</Soft>, <Soft>Changed</Soft>];
  }
}
