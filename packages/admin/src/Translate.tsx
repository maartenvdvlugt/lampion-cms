/** A page in another language: the original, and below it the translation. */
import { directionOf } from '@lampion-cms/core';
import { Copy, EyeOff, Languages, TriangleAlert, Undo2 } from 'lucide-react';
import { useEffect } from 'react';
import { Checkbox } from 'react-aria-components';
import { Tips, tipsId, useCalmTips } from './Accessibility.tsx';
import { compare } from './Check.tsx';
import { explain, isFixed, same } from './content.ts';
import { Bar, Clash, goTo, idOf } from './Edit.tsx';
import type { Page, PageState } from './editing.ts';
import { FieldInput, iconOf, SlugInput } from './Fields.tsx';
import { AudienceProvider } from './Photos.tsx';
import { to } from './route.ts';
import { useSetup } from './setup.ts';
import { languageName } from './texts.ts';
import { asValue, fieldOf, inLanguage, labelOfPiece, type LanguageState } from './translating.ts';
import { Action, Explain, Title, useName, usePage, WhenLoaded } from './ui.tsx';

/** Above a page: the same page in every language. Not there on a website with one language. */
export function InLanguages({ page, current }: { page: Page; current?: string }) {
  const { config, t } = useSetup();
  const { languages } = usePage(page);
  if (languages.length === 0) return null;
  return (
    <nav className="langs" aria-label={t.translate.languages}>
      <Languages className="ic" aria-hidden />
      <a href={to.edit(page)} aria-current={current === undefined ? 'page' : undefined}>
        {languageName(t, config.site.language)}
      </a>
      {languages.map(({ language, toDo }) => (
        <a key={language} href={to.translate(page, language)} aria-current={current === language ? 'page' : undefined}>
          {languageName(t, language)}
          {toDo > 0 && (
            <span className="count">
              <span aria-hidden="true">{toDo}</span>
              <span className="hide">{t.translate.toDo(toDo)}</span>
            </span>
          )}
        </a>
      ))}
    </nav>
  );
}

export const Translate = ({ page, language, at }: { page: Page; language: string; at: string | undefined }) => (
  <WhenLoaded page={page}>{() => <AudienceProvider value={page.audience}><Form page={page} language={language} at={at} /></AudienceProvider>}</WhenLoaded>
);

function Form({ page, language, at }: { page: Page; language: string; at: string | undefined }) {
  const { config, t } = useSetup();
  const state = usePage(page);
  const name = useName(page);
  const one = state.languages.find((other) => other.language === language)!;
  const hidden = inLanguage(language, 'hidden');
  const here = languageName(t, language);
  const slug = inLanguage(language, 'slug');
  useEffect(() => {
    const path = one.pieces.find((piece) => at === piece.path || at?.startsWith(`${piece.path}.`))?.path;
    if (at && path) goTo(inLanguage(language, path), at.slice(path.length + 1));
  }, [at, language]);
  return (
    <>
      <Bar page={page} state={state} language={language} />
      <a className={`text ${isFixed(page) ? 'phone' : ''}`} href={to.overview(page)}>
        ‹ {isFixed(page) ? t.pages.all : config.types[page.type]?.label}
      </a>
      <div className="head">
        <Title>{t.translate.title(name, here)}</Title>
      </div>
      <InLanguages page={page} current={language} />
      {one.problems.length > 0 && (
        <ul className="fix bad err">
          {one.problems.map((problem) => (
            <li key={`${problem.path} ${problem.code}`}>{explain(t, page.parts, problem)}</li>
          ))}
        </ul>
      )}
      {!one.isIn && !one.hidden && <p className="soft">{t.translate.notYet(here)}</p>}
      <div className="parts">
        {!one.hidden && one.pieces.map((piece) => <Section key={piece.path} page={page} state={state} one={one} piece={piece} />)}
        {!one.hidden && slug in state.values && (
          <section className="part big" id={idOf(slug)}>
            <div className="lab">
              <label id={`${idOf(slug)}-label`} htmlFor={`${idOf(slug)}-in`}>
                {t.edit.slug}
              </label>
              <Explain about={t.edit.slug}>{t.edit.slugHint}</Explain>
            </div>
            <div className="field">
              <Clash page={page} state={state} part={{ path: slug, field: { kind: 'text', label: '' } }} />
              <SlugInput
                id={`${idOf(slug)}-in`}
                labelledBy={`${idOf(slug)}-label`}
                describedBy=""
                invalid={one.problems.some(({ path }) => path === 'slug')}
                field={{ kind: 'text', label: '' }}
                language={language}
                value={String(state.values[slug] || one.slug || '')}
                onChange={(next) => page.change(slug, next)}
              />
            </div>
          </section>
        )}
        <div className="ends">
          <Checkbox className="open" isSelected={state.values[hidden] === true} onChange={(next) => page.change(hidden, next)}>
            <span className="box" aria-hidden="true" />
            <EyeOff className="ic" aria-hidden /> {t.translate.leaveOut(here)}
          </Checkbox>
        </div>
      </div>
    </>
  );
}

/** These are filled in right away. Anything else starts as the original, and is only changed when needed. */
const TYPED = new Set(['text', 'longText', 'richText', 'email', 'phone', 'price']);

function Section({ page, state, one, piece }: { page: Page; state: PageState; one: LanguageState; piece: LanguageState['pieces'][number] }) {
  const { t } = useSetup();
  const path = inLanguage(one.language, piece.path);
  const field = fieldOf(piece);
  const id = idOf(path);
  const name = labelOfPiece(t, page.parts, state.values, piece);
  const Icon = iconOf(field);
  const value = state.values[path];
  const [here, base] = [languageName(t, one.language), languageName(t, one.base)];
  const original = asValue(field, piece.original);
  const [, shown] = compare(t, { path, field }, original, original, true);
  const isTyped = TYPED.has(field.kind) && (piece.state !== 'same' || field.kind !== 'price');
  const nothing = asValue(field);
  const calm = useCalmTips(state.tips.filter((tip) => tip.path === path && tip.code !== 'not-translated'));
  return (
    <section
      id={id}
      className="part big"
      onFocus={calm.onEnter}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) calm.onLeave();
      }}
    >
      <div className="lab">
        <h2 id={`${id}-label`}>
          <Icon className="ic" aria-hidden />
          {name}
        </h2>
        {(piece.state === 'missing' || piece.state === 'outdated') && (
          <span className="st">
            <span className="tag">{piece.state === 'missing' ? t.translate.missing : t.translate.outdated}</span>
          </span>
        )}
      </div>
      <div className="field">
        <Clash page={page} state={state} part={{ path, field }} />
        <div id={`${id}-original`} className="orig">
          <p>{base}</p>
          <div lang={one.base} dir={directionOf(one.base)}>
            {shown}
          </div>
        </div>
        {(isTyped || value !== undefined) && (
          <div lang={one.language} dir={directionOf(one.language)}>
            <FieldInput
              id={`${id}-in`}
              labelledBy={`${id}-label`}
              describedBy={`${id}-original ${tipsId(id)}`}
              invalid={false}
              field={field}
              language={one.language}
              value={value ?? nothing}
              // Without anything in it, visitors see the original again.
              onChange={(next) => page.change(path, same(next, nothing) ? undefined : next)}
            />
          </div>
        )}
        <Tips id={id} tips={calm.tips} />
        <div className="acts">
          {piece.state === 'outdated' && (
            <Action about={name} onPress={() => page.change(path, value)}>
              {t.translate.stillRight}
            </Action>
          )}
          {['text', 'longText'].includes(field.kind) && ['missing', 'outdated'].includes(piece.state) && !same(value, original) && (
            <Action kind="text" icon={Copy} about={name} onPress={() => page.change(path, original)}>
              {t.translate.sameAs(base)}
            </Action>
          )}
          {value === undefined && (!isTyped || field.kind === 'richText') && (
            <Action kind="text" icon={Copy} about={name} onPress={() => page.change(path, original)}>
              {field.kind === 'richText' || piece.state === 'missing' ? t.translate.copy : t.translate.different(here)}
            </Action>
          )}
          {value !== undefined && !(isTyped && ['text', 'longText'].includes(field.kind)) && (
            <Action kind="text" icon={Undo2} about={name} onPress={() => page.change(path, undefined)}>
              {t.translate.sameAs(base)}
            </Action>
          )}
        </div>
      </div>
    </section>
  );
}

/** Below the status of a page in a list: where something is left to translate. */
export function ToTranslate({ languages }: { languages: readonly LanguageState[] }) {
  const { t } = useSetup();
  const names = languages.filter(({ toDo }) => toDo > 0).map(({ language }) => languageName(t, language));
  if (names.length === 0) return null;
  return (
    <span className="todo">
      <TriangleAlert className="ic" aria-hidden />
      {t.translate.pageToDo(new Intl.ListFormat(t.locale).format(names))}
    </span>
  );
}
