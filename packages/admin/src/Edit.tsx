import { History, Search, Send, TriangleAlert, Undo2 } from 'lucide-react';
import { useEffect, useState, type ReactNode } from 'react';
import { compare } from './Check.tsx';
import { explain, hintOf, labelOf, partOf, type Part } from './content.ts';
import type { Page, PageState } from './editing.ts';
import { FieldInput, iconOf } from './Fields.tsx';
import { Status } from './Pages.tsx';
import { PreviewOr } from './Preview.tsx';
import { to } from './route.ts';
import { useSetup } from './setup.ts';
import { Action, Explain, Go, Title, usePage, WhenLoaded } from './ui.tsx';

export const Edit = ({ page, at }: { page: Page; at: string | undefined }) => (
  <WhenLoaded page={page}>{() => <Form page={page} at={at} />}</WhenLoaded>
);

/** The id of a part on the screen. */
const idOf = (path: string) => `part-${path.replace('.', '-')}`;

function Form({ page, at }: { page: Page; at: string | undefined }) {
  const { config, t } = useSetup();
  const state = usePage(page);
  // A mistake shows after someone leaves a part, and not while they are still typing.
  const [visited, setVisited] = useState<readonly string[]>([]);

  useEffect(() => {
    if (!at) return;
    setVisited([at]);
    const part = document.getElementById(idOf(at));
    part?.scrollIntoView({ block: 'center' });
    part?.querySelector<HTMLElement>('input, textarea, select, button:not(.i)')?.focus({ preventScroll: true });
  }, [at]);

  const show = (part: Part) => (
    <Section
      key={part.path}
      page={page}
      part={part}
      state={state}
      onLeave={() => setVisited((old) => (old.includes(part.path) ? old : [...old, part.path]))}
      problems={
        visited.includes(part.path)
          ? state.problems.filter((problem) => partOf(page.parts, problem) === part).map((problem) => explain(t, page.parts, problem))
          : []
      }
    />
  );
  const description = page.parts.find(({ path }) => path === 'description');

  return (
    <>
      <Bar page={page} state={state} />
      <a className="text phone" href={to.pages}>
        ‹ {t.pages.all}
      </a>
      <div className="head">
        <Title>{config.types[page.name]?.label ?? page.name}</Title>
        <div className="phone links">
          <Links page={page} state={state} kind="text" />
        </div>
      </div>
      <div className="parts">
        {page.parts.filter((part) => part !== description).map(show)}
        {description && (
          <details className="google" open={at === 'description' || undefined}>
            <summary>
              <Search className="ic" aria-hidden />
              {t.edit.inGoogle}
            </summary>
            <InGoogle page={page} text={String(state.values.description)} />
            {show(description)}
          </details>
        )}
      </div>
    </>
  );
}

/** About what Google shows. Google can choose other words. */
function InGoogle({ page, text }: { page: Page; text: string }) {
  const { config } = useSetup();
  const type = config.types[page.name];
  return (
    <div className="goog" aria-hidden="true">
      {new URL(type?.path ?? '/', config.site.url).href}
      <b>
        {type?.label} | {config.site.name}
      </b>
      {text}
    </div>
  );
}

function Links({ page, state, kind }: { page: Page; state: PageState; kind: 'text' | 'plain' }) {
  const { t } = useSetup();
  return (
    <>
      {state.publishedAt && (
        <Go href={to.history(page.name)} icon={History} kind={kind}>
          {t.history.title}
        </Go>
      )}
      <PreviewOr page={page} kind={kind} />
    </>
  );
}

interface SectionProps {
  page: Page;
  part: Part;
  state: PageState;
  problems: string[];
  onLeave: () => void;
}
function Section({ page, part, state, problems, onLeave }: SectionProps) {
  const { t } = useSetup();
  const { path, field } = part;
  const name = labelOf(t, part);
  const hint = hintOf(t, part);
  const id = idOf(path);
  const changed = state.live !== null && state.changes.includes(part);
  const conflict = state.conflicts.find((other) => other.path === path);
  const [theirs, mine] = conflict ? compare(t, part, conflict.theirs, state.values[path], false) : [];
  const Icon = iconOf(field);
  const isLine = field.kind === 'text' || field.kind === 'longText';
  const label: ReactNode = (
    <>
      <Icon className="ic" aria-hidden />
      {name}
    </>
  );
  return (
    <section
      id={id}
      className={`part ${isLine ? '' : 'big'}`}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) onLeave();
      }}
    >
      <div className="lab">
        {isLine ? (
          <label id={`${id}-label`} htmlFor={`${id}-in`}>
            {label}
          </label>
        ) : (
          <h2 id={`${id}-label`}>{label}</h2>
        )}
        {hint && <Explain about={name}>{hint}</Explain>}
        {changed && (
          <span className="st">
            <span className="tag">{t.edit.changed}</span>
            <Action kind="text" icon={Undo2} about={t.edit.undoWhat(name)} onPress={() => page.undo(path)}>
              {t.edit.undo}
            </Action>
          </span>
        )}
      </div>
      <div className="field">
        {conflict && (
          <div className="fix bad" role="alert">
            <p>
              <b>{t.edit.conflict}</b> {t.edit.conflictQuestion}
            </p>
            <dl className="ba">
              <div>
                <dt>{t.edit.theirs}</dt>
                <dd>{theirs}</dd>
              </div>
              <div>
                <dt>{t.edit.yours}</dt>
                <dd>{mine}</dd>
              </div>
            </dl>
            <div className="acts">
              <Action onPress={() => page.resolve(path, 'mine')}>{t.edit.keepMine}</Action>
              <Action onPress={() => page.resolve(path, 'theirs')}>{t.edit.useTheirs}</Action>
            </div>
          </div>
        )}
        <FieldInput
          id={`${id}-in`}
          labelledBy={`${id}-label`}
          describedBy={`${id}-problem`}
          invalid={problems.length > 0}
          field={field}
          value={state.values[path]}
          onChange={(value) => page.change(path, value)}
        />
        <div id={`${id}-problem`} className="err" role="status">
          {problems.map((problem) => (
            <p key={problem}>{problem}</p>
          ))}
        </div>
      </div>
    </section>
  );
}

function Bar({ page, state }: { page: Page; state: PageState }) {
  const { t } = useSetup();
  const wrong = state.saving === 'waiting' || state.saving === 'refused' || state.saving === 'conflict';
  return (
    <div className="bar">
      <div className="state">
        <Status {...state} />
        <p className={wrong ? 'err' : 'soft'}>
          {wrong && <TriangleAlert className="ic" aria-hidden />}
          {t.edit.saving[state.saving]}
        </p>
        {/* Only what matters is read out, not every save. */}
        <span className="hide" role="status">
          {wrong ? t.edit.saving[state.saving] : ''}
        </span>
      </div>
      <div className="wide">
        <Links page={page} state={state} kind="plain" />
      </div>
      {state.changes.length > 0 && (
        <Go kind="go" icon={Send} href={to.check(page.name)}>
          {t.check.checkAndPublish}
        </Go>
      )}
    </div>
  );
}
