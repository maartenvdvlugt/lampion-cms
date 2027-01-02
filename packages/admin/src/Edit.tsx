import { Eye, EyeOff, History, List, Search, Send, Trash2, TriangleAlert, Undo2 } from 'lucide-react';
import { useEffect, useState, type ReactNode } from 'react';
import { Tips, tipsId, useCalmTips } from './Accessibility.tsx';
import { compare } from './Check.tsx';
import { explain, hintOf, isFixed, isForGoogle, labelOf, listOn, partOf, pathOf, type Part } from './content.ts';
import type { Page, PageState } from './editing.ts';
import { FieldInput, iconOf, SlugInput } from './Fields.tsx';
import { Status } from './Pages.tsx';
import { Audiences, OpenFiles } from './Audience.tsx';
import { AudienceProvider } from './Photos.tsx';
import { PreviewOr } from './Preview.tsx';
import { OpenProvider } from './Related.tsx';
import { to } from './route.ts';
import { InLanguages } from './Translate.tsx';
import { useSetup } from './setup.ts';
import { asValue } from './translating.ts';
import { Action, Ask, Explain, Go, Title, useName, usePage, WhenLoaded } from './ui.tsx';

interface EditProps {
  page: Page;
  at: string | undefined;
  /** Something happened to an item that the list should tell about. */
  onDone: (what: 'off' | 'deleted' | 'back') => void;
}
export const Edit = (props: EditProps) => (
  <WhenLoaded page={props.page}>
    {() => (
      <AudienceProvider value={props.page.audience}>
        <OpenProvider value={{ id: props.page.id, audience: props.page.audience }}>
          <Form {...props} />
        </OpenProvider>
      </AudienceProvider>
    )}
  </WhenLoaded>
);

/** The id of a part on the screen. */
export const idOf = (path: string) => `part-${path.replace(/[./]/g, '-')}`;

/** Scrolls to a part, and puts the cursor in it. `inside` is the id of a row, or of a part of a long text. */
export function goTo(path: string, inside = ''): void {
  const part = document.getElementById(idOf(path));
  const id = CSS.escape(inside);
  const place = (inside && part?.querySelector(`[data-row="${id}"], [data-block="${id}"]`)) || part;
  place?.scrollIntoView({ block: 'center' });
  const field = place?.querySelector<HTMLElement>('.typing [role="textbox"], input, textarea, select') ?? place?.querySelector<HTMLElement>('button:not(.i)');
  field?.focus({ preventScroll: true });
}

function Form({ page, at, onDone }: EditProps) {
  const { config, t } = useSetup();
  const state = usePage(page);
  const name = useName(page);
  const list = isFixed(page) ? listOn(config, page.type) : undefined;
  // A mistake shows after someone leaves a part, and not while they are still typing.
  const [visited, setVisited] = useState<readonly string[]>([]);

  const wanted = page.parts.find(({ path }) => at === path || at?.startsWith(`${path}.`))?.path;
  useEffect(() => {
    if (!at || !wanted) return;
    setVisited([wanted]);
    goTo(wanted, at.slice(wanted.length + 1));
  }, [at, wanted]);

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
  const forGoogle = page.parts.filter(isForGoogle);

  return (
    <>
      <Bar page={page} state={state} />
      <a className={`text ${isFixed(page) ? 'phone' : ''}`} href={to.overview(page)}>
        ‹ {isFixed(page) ? t.pages.all : config.types[page.type]?.label}
      </a>
      <div className="head">
        <Title>{name}</Title>
        <div className="phone links">
          <Links page={page} state={state} kind="text" />
        </div>
      </div>
      <InLanguages page={page} />
      <div className="parts">
        {page.parts.filter((part) => !isForGoogle(part)).map(show)}
        {list && (
          <p className="soft">
            {t.lists.itemsAreIn}{' '}
            <Go kind="text" icon={List} href={to.list(list)}>
              {config.types[list]?.label ?? list}
            </Go>
          </p>
        )}
        {forGoogle.length > 0 && (
          <details className="google" open={forGoogle.some(({ path }) => path === wanted) || undefined}>
            <summary>
              <Search className="ic" aria-hidden />
              {t.edit.inGoogle}
            </summary>
            <InGoogle page={page} name={name} state={state} />
            {forGoogle.map(show)}
          </details>
        )}
        {!isFixed(page) && !state.isNew && <Ends page={page} name={name} state={state} onDone={onDone} />}
      </div>
    </>
  );
}

/** About what Google shows. Google can choose other words. */
function InGoogle({ page, name, state }: { page: Page; name: string; state: PageState }) {
  const { config } = useSetup();
  const path = pathOf(config, page.type, state.values.slug) ?? '/';
  return (
    <div className="goog" aria-hidden="true">
      {decodeURI(new URL(path, config.site.url).href)}
      <b>{String(state.values.searchTitle) || (path === '/' ? config.site.name : `${name} | ${config.site.name}`)}</b>
      {String(state.values.description)}
    </div>
  );
}

/** What you can do with a whole item. Fixed pages belong to the developer. */
function Ends({ page, name, state, onDone }: { page: Page; name: string; state: PageState; onDone: EditProps['onDone'] }) {
  const { t } = useSetup();
  const [asking, setAsking] = useState<'off' | 'deleted'>();
  const [failed, setFailed] = useState(false);
  const act = async (what: 'off' | 'deleted' | 'back') => {
    setAsking(undefined);
    setFailed(false);
    try {
      await (what === 'off' ? page.takeOff() : page.setInBin(what === 'deleted'));
      onDone(what);
    } catch {
      setFailed(true);
    }
  };
  return (
    <div className="ends">
      {state.inBin ? (
        <>
          <p>{t.lists.inBin}</p>
          <Action icon={Undo2} onPress={() => void act('back')}>
            {t.lists.putBack}
          </Action>
        </>
      ) : (
        <>
          {state.live && (
            <Action icon={EyeOff} onPress={() => setAsking('off')}>
              {t.lists.takeOff}
            </Action>
          )}
          {/* Visitors notice nothing when it isn't on the website, and it can be put back. */}
          <Action icon={Trash2} onPress={() => (state.live ? setAsking('deleted') : void act('deleted'))}>
            {t.lists.delete}
          </Action>
        </>
      )}
      <p className="err" role="alert">
        {failed && t.lists.failed}
      </p>
      <Ask
        title={asking === 'off' ? t.lists.takeOffAsk(name) : t.lists.deleteAsk(name)}
        yes={asking === 'off' ? t.lists.takeOff : t.lists.delete}
        isOpen={asking !== undefined}
        onYes={() => asking && void act(asking)}
        onClose={() => setAsking(undefined)}
      >
        {asking === 'off' ? t.lists.takeOffWhat : t.lists.deleteWhat}
      </Ask>
    </div>
  );
}

function Links({ page, state, kind, language }: { page: Page; state: PageState; kind: 'text' | 'plain'; language?: string }) {
  const { t } = useSetup();
  return (
    <>
      {state.publishedAt && (
        <Go href={to.history(page)} icon={History} kind={kind}>
          {t.history.title}
        </Go>
      )}
      <PreviewOr page={page} kind={kind} {...(language && { language })} />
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
  const changed = state.live !== null && state.changes.some((other) => other.path === path);
  const Icon = path === 'audience' ? Eye : iconOf(field);
  const Input = path === 'slug' ? (SlugInput as typeof FieldInput) : path === 'audience' ? (Audiences as typeof FieldInput) : FieldInput;
  const isLine = path !== 'audience' && ['text', 'longText', 'email', 'phone', 'number', 'price', 'date', 'dateTime', 'choice'].includes(field.kind);
  const calm = useCalmTips(state.tips.filter((tip) => tip.path === path));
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
      onFocus={calm.onEnter}
      onBlur={(event) => {
        if (event.currentTarget.contains(event.relatedTarget)) return;
        onLeave();
        calm.onLeave();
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
        <Clash page={page} state={state} part={part} />
        <Input
          id={`${id}-in`}
          labelledBy={`${id}-label`}
          describedBy={`${id}-problem ${tipsId(id)}`}
          invalid={problems.length > 0}
          field={field}
          value={state.values[path]}
          onChange={(value) => page.change(path, value)}
        />
        {path === 'audience' && state.hasOpenFiles && <OpenFiles />}
        <div id={`${id}-problem`} className="err" role="status">
          {problems.map((problem) => (
            <p key={problem}>{problem}</p>
          ))}
        </div>
        <Tips id={id} tips={calm.tips} />
      </div>
    </section>
  );
}

/** Someone else changed the same part. The editor chooses. */
export function Clash({ page, state, part }: { page: Page; state: PageState; part: Part }) {
  const { t } = useSetup();
  const { path } = part;
  const conflict = state.conflicts.find((other) => other.path === path);
  if (!conflict) return null;
  const nothing = asValue(part.field);
  const [theirs, mine] = compare(t, part, conflict.theirs ?? nothing, state.values[path] ?? nothing, false);
  return (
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
  );
}

export function Bar({ page, state, language }: { page: Page; state: PageState; language?: string }) {
  const { t } = useSetup();
  const live = language ? state.languages.find((one) => one.language === language)?.isLive : state.live;
  const wrong = state.saving === 'waiting' || state.saving === 'refused' || state.saving === 'conflict';
  return (
    <div className="bar">
      <div className="state">
        <Status live={live} toPublish={state.toPublish} />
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
        <Links page={page} state={state} kind="plain" {...(language && { language })} />
      </div>
      {state.toPublish > 0 && (
        <Go kind="go" icon={Send} href={to.check(page)}>
          {t.check.checkAndPublish}
        </Go>
      )}
    </div>
  );
}
