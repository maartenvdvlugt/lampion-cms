/** The moment between editing and the website: what is different, and is it right? */
import { DAYS, type Address, type Block, type Image, type OpeningHours, type Related } from '@lampion-cms/core';
import { CircleAlert, CircleCheck, Eye, Send, Undo2 } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { Checkbox } from 'react-aria-components';
import { TipsToCheck } from './Accessibility.tsx';
import { difference, explain, inWords, labelOf, partOf, wordsOf, same, type Part } from './content.ts';
import type { Page } from './editing.ts';
import { iconOf } from './Fields.tsx';
import { OpenFiles } from './Audience.tsx';
import { PhotoView } from './Photos.tsx';
import { PreviewOr } from './Preview.tsx';
import { RelatedNames } from './Related.tsx';
import { to } from './route.ts';
import { useSetup } from './setup.ts';
import { NotWhatWasChecked } from './store.ts';
import { clock, countryName, dateAndTime, languageName, weekday, type Texts } from './texts.ts';
import { asValue, canPublish, labelOfPiece, splitPath } from './translating.ts';
import { Action, Go, Soft, Title, useName, usePage, WhenLoaded } from './ui.tsx';

interface CheckProps {
  page: Page;
  onPublished: (version: string) => void;
}
export const Check = (props: CheckProps) => (
  <WhenLoaded page={props.page}>{() => <Changes {...props} />}</WhenLoaded>
);

/** What can be published on its own: the page in one language. */
interface Group {
  language: string;
  /** False when it has to come along, such as for a new page: that starts in the main language. */
  isFree: boolean;
  changes: { part: Part; label: string; before: unknown; after: unknown }[];
  toFix: { href: string; text: string }[];
  toDo: number;
}

function Changes({ page, onPublished }: CheckProps) {
  const { config, t } = useSetup();
  const state = usePage(page);
  const { changes, problems, conflicts, live, values, languages, hasOpenFiles } = state;
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState('');
  const [left, setLeft] = useState<readonly string[]>([]);
  const label = useName(page);
  const main = config.site.language;

  const groups: Group[] = [
    {
      language: main,
      // A translation can't go online for other people than the page itself.
      isFree: live !== null && !changes.some(({ path }) => path === 'audience'),
      changes: changes.map((part) => ({ part, label: labelOf(t, part), before: live?.[part.path], after: values[part.path] })),
      toFix: problems.map((problem) => ({ href: to.edit(page, partOf(page.parts, problem)?.path), text: explain(t, page.parts, problem) })),
      toDo: 0,
    },
    ...languages.filter(canPublish).map((one): Group => ({
      language: one.language,
      // Taking texts off the website never waits.
      isFree: !languages.some(({ language, hidden }) => hidden && (language === one.language || language === one.base)),
      changes: one.changes.map((part) => {
        const nothing = asValue(part.field);
        const show = (value: unknown) => (part.piece === 'hidden' ? (value ? t.translate.isOut : t.translate.isIn) : (value ?? nothing));
        return {
          part: part.piece === 'hidden' ? { ...part, field: { kind: 'text', label: '' } } : part,
          label:
            part.piece === 'hidden'
              ? t.translate.visible
              : labelOfPiece(t, page.parts, values, one.pieces.find(({ path }) => path === part.piece) ?? { path: part.piece, only: null }),
          before: show(live?.[part.path]),
          after: show(values[part.path]),
        };
      }),
      toFix: one.problems.map((problem) => ({ href: to.translate(page, one.language), text: explain(t, page.parts, problem) })),
      toDo: one.toDo,
    })),
  ].filter((group) => group.changes.length > 0);
  // Without more languages there is nothing to choose, and this screen looks like there is only one.
  const isOne = groups.length === 1 && groups[0]?.language === main;
  const chosen = groups.filter(({ language, isFree }) => !isFree || !left.includes(language));
  const nameOf = (language: string) => languageName(t, language);
  const withLanguage = (language: string, text: string) => (isOne ? text : `${nameOf(language)}: ${text}`);

  const toFix = [
    ...conflicts.map(({ path }) => {
      const other = splitPath(path);
      const part = page.parts.find((one) => one.path === path);
      const what = part ? labelOf(t, part) : labelOfPiece(t, page.parts, values, { path: other?.path ?? '', only: null });
      return { href: other ? to.translate(page, other.language) : to.edit(page, path), text: t.check.conflict(what) };
    }),
    ...chosen.flatMap((group) => group.toFix.map(({ href, text }) => ({ href, text: withLanguage(group.language, text) }))),
  ];

  const publish = async () => {
    setBusy(true);
    setFailed('');
    const names = chosen.map(({ language }) => language);
    try {
      onPublished(
        await page.publish({
          // Without changes of its own it can always come along.
          main: names.includes(main) || changes.length === 0,
          translations: names.filter((language) => language !== main),
        }),
      );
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
  if (groups.length === 0 && !busy) {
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
      {!isOne && groups.length > 0 && (
        <fieldset className="in-langs">
          <legend>{t.translate.publishIn}</legend>
          {groups.map(({ language, isFree }) => (
            <Checkbox
              key={language}
              className="open"
              isSelected={!isFree || !left.includes(language)}
              isDisabled={!isFree}
              onChange={(yes) => setLeft(yes ? left.filter((one) => one !== language) : [...left, language])}
            >
              <span className="box" aria-hidden="true" />
              {nameOf(language)}
            </Checkbox>
          ))}
        </fieldset>
      )}
      {toFix.length > 0 && (
        <section className="fix bad">
          <h2>
            <CircleAlert className="ic" aria-hidden />
            {t.check.fixFirst}
          </h2>
          <ul>
            {toFix.map(({ href, text }) => (
              <li key={text}>
                <a href={href}>{text}</a>
              </li>
            ))}
          </ul>
        </section>
      )}
      {hasOpenFiles && <OpenFiles />}
      {chosen.map((group) => (
        <div key={group.language} className="group">
          {!isOne && <h2>{nameOf(group.language)}</h2>}
          {group.toDo > 0 && (
            <p className="soft">
              {t.translate.sees(group.toDo, nameOf(languages.find(({ language }) => language === group.language)?.base ?? main))}{' '}
              <a href={to.translate(page, group.language)}>{t.check.keepEditing}</a>
            </p>
          )}
          <div className="sheet">
            {group.changes.map((change) => (
              <Change key={change.part.path} page={page} {...change} isNew={!live} isUnder={!isOne} />
            ))}
          </div>
        </div>
      ))}
      <TipsToCheck page={page} state={state} paths={new Set(chosen.flatMap((group) => group.changes.map(({ part }) => part.path)))} />
      <div className="acts pub">
        {toFix.length === 0 && chosen.length > 0 && (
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

interface ChangeProps {
  page: Page;
  part: Part;
  label: string;
  before: unknown;
  after: unknown;
  isNew: boolean;
  /** Below the heading of a language. */
  isUnder: boolean;
}
function Change({ page, part, label, before, after, isNew, isUnder }: ChangeProps) {
  const { t } = useSetup();
  const Icon = part.path === 'audience' ? Eye : iconOf(part.field);
  const Heading = isUnder ? 'h3' : 'h2';
  const [old, next] = compare(t, part, before, after, isNew);
  return (
    <section className="chg">
      <div className="lab">
        <Heading>
          <Icon className="ic" aria-hidden />
          {label}
        </Heading>
        {!isNew && (
          <Action kind="text" icon={Undo2} about={t.edit.undoWhat(label)} onPress={() => page.undo(part.path)}>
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
    case 'related': {
      const show = (value: unknown) => <RelatedNames field={field} value={(value ?? []) as Related[]} />;
      return [isNew ? null : show(before), show(after)];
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
