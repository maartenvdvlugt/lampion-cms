/** Tips that help every visitor: beside the field, before publishing, and for the whole website. */
import { CircleAlert, CircleCheck, CircleDot, Info, Lightbulb, Pencil, RotateCw, Send } from 'lucide-react';
import { createContext, useContext, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { isFixed, labelOf } from './content.ts';
import type { Page, PageState } from './editing.ts';
import type { PageTips, Report } from './report.ts';
import { to } from './route.ts';
import { useSetup } from './setup.ts';
import { languageName, type Texts } from './texts.ts';
import { keyOf, type Tip } from './tips.ts';
import { labelOfPiece, splitPath } from './translating.ts';
import { Action, Go, Loading, Title } from './ui.tsx';

const ReportContext = createContext<Report | null>(null);
export const ReportProvider = ReportContext.Provider;
function useReport() {
  const report = useContext(ReportContext)!;
  return [useSyncExternalStore(report.subscribe, report.getState), report] as const;
}

const LONG = 40;
const short = (words: string) => (words.length > LONG ? `${words.slice(0, LONG).replace(/\s\S*$/, '')}…` : words);
const says = (t: Texts, { code, words, count }: Tip) => t.tips.says[code](short(words), count);
const placeOf = (t: Texts, { inside }: Tip) => inside && t.tips[inside.kind](inside.place);

// ---------- Beside a field ----------

/**
 * A new tip waits until someone leaves the part, so nobody is corrected in the middle of a word.
 * A tip that is solved goes right away.
 */
export function useCalmTips(all: readonly Tip[]) {
  const [known, setKnown] = useState<ReadonlySet<string>>();
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  return {
    tips: known ? all.filter((tip) => known.has(keyOf(tip))) : all,
    onEnter: () => {
      clearTimeout(timer.current);
      setKnown((old) => old ?? new Set(all.map(keyOf)));
    },
    onLeave: () => {
      // A little later, so a button below doesn't move away while someone presses it.
      clearTimeout(timer.current);
      timer.current = setTimeout(() => setKnown(undefined), 300);
    },
  };
}

export const tipsId = (id: string) => `${id}-tips`;
export function Tips({ id, tips }: { id: string; tips: readonly Tip[] }) {
  const { t } = useSetup();
  return (
    <div className="tips" role="status">
      {/* Only the tips themselves are read out with the field. */}
      <span id={tipsId(id)} hidden>
        {tips.map((tip) => `${t.tips.tip}: ${says(t, tip)}`).join(' ')}
      </span>
      {tips.map((tip) => (
        <div className="tip" key={keyOf(tip)}>
          <Lightbulb className="ic" aria-hidden />
          <p>
            <span className="hide">{t.tips.tip}: </span>
            {tip.inside && <b>{placeOf(t, tip)}: </b>}
            {says(t, tip)}
          </p>
          <Why tip={tip} />
        </div>
      ))}
    </div>
  );
}

const Why = ({ tip }: { tip: Tip }) => {
  const { t } = useSetup();
  return (
    <details className="why">
      <summary>
        {t.tips.why}
        <span className="hide"> {says(t, tip)}</span>
      </summary>
      <p>{t.tips.because[tip.code]}</p>
    </details>
  );
};

// ---------- Before publishing ----------

const hrefOf = (page: PageTips['place'], tip: Tip) => {
  const other = splitPath(tip.path);
  if (tip.code === 'not-translated' && other) return to.translate(page, other.language);
  const part = `${other?.path ?? tip.path}${tip.inside ? `.${tip.inside.id}` : ''}`;
  return other ? to.translate(page, other.language, part) : to.edit(page, part);
};

/** Tips about what is going to be published. They never stop anyone. */
export function TipsToCheck({ page, state, paths }: { page: Page; state: PageState; paths: ReadonlySet<string> }) {
  const { t } = useSetup();
  const tips = state.tips.filter(({ code, path }) => code !== 'not-translated' && paths.has(path));
  const label = useLabel(page);
  if (tips.length === 0) return null;
  return (
    <section className="fix optional">
      <h2>
        <Lightbulb className="ic warm" aria-hidden />
        {t.tips.tips}
      </h2>
      <p className="soft">{t.tips.optional}</p>
      <ul>
        {tips.map((tip) => (
          <li key={keyOf(tip)}>
            <a href={hrefOf(page, tip)}>
              {label(tip)}: {says(t, tip)}
            </a>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** Where on the page: "Text, part 3 · Dutch". */
function useLabel(page: Page) {
  const { t } = useSetup();
  return (tip: Tip) => {
    const other = splitPath(tip.path);
    const part = page.parts.find(({ path }) => path === tip.path);
    const name = part ? labelOf(t, part) : labelOfPiece(t, page.parts, page.state.values, { path: other?.path ?? tip.path, only: null });
    return [[name, placeOf(t, tip)].filter(Boolean).join(', '), other && languageName(t, other.language)].filter(Boolean).join(' · ');
  };
}

// ---------- The whole website ----------

/** In the menu. Counts what is checked so far. */
export function TipCount() {
  const { t } = useSetup();
  const [{ count }] = useReport();
  if (count === 0) return null;
  return (
    <span className="num">
      <span aria-hidden="true">{count}</span>
      <span className="hide">{t.tips.count(count)}</span>
    </span>
  );
}

export function Accessibility() {
  const { config, help, t } = useSetup();
  const [{ loaded, pages, lists, count }, report] = useReport();
  useEffect(() => report.checkLists(), [report]);
  const nameOf = ({ place, title }: PageTips) => {
    const type = config.types[place.type];
    return isFixed(place) ? (type?.label ?? place.type) : title.trim() || t.lists.untitled(type?.itemLabel);
  };
  const labelOfList = (type: string) => config.types[type]?.label ?? type;
  const reading = lists.filter(({ state }) => state === 'waiting' || state === 'reading');
  const failed = lists.filter(({ state }) => state === 'failed');
  const unfinished = lists.filter(({ state, hasMore }) => state === 'done' && hasMore);
  const isBusy = !loaded || reading.length > 0;
  const withTips = pages.filter(({ tips }) => tips.length > 0);
  const solved = pages.filter((page) => page.solved > 0);
  return (
    <>
      <div className="head">
        <Title>{t.tips.title}</Title>
      </div>
      <p className="soft">{t.tips.about}</p>
      {!loaded && <Loading />}
      {/* Said once everything is checked, also to a screen reader. */}
      <p className={isBusy ? 'soft checking' : 'hide'} role="status">
        {loaded && reading.length > 0
          ? t.tips.checking(new Intl.ListFormat(t.locale).format(reading.map(({ type }) => labelOfList(type))))
          : !isBusy && t.tips.count(count)}
      </p>
      {!isBusy && count === 0 && (
        <section className="msg">
          <CircleCheck className="ic" aria-hidden />
          <h2>{failed.length > 0 || unfinished.length > 0 ? t.tips.noneYet : t.tips.none}</h2>
        </section>
      )}
      {loaded &&
        withTips.map((page) => (
          <section key={`${page.place.type} ${page.place.id}`} className="group">
            <h2 dir="auto">{nameOf(page)}</h2>
            <ul className="sheet">
              {page.tips.map((tip) => (
                <TipRow key={keyOf(tip)} page={page} name={nameOf(page)} tip={tip} />
              ))}
            </ul>
          </section>
        ))}
      {loaded &&
        solved.map((page) => (
          <section key={`${page.place.type} ${page.place.id}`} className="msg below">
            <CircleDot className="ic warm" aria-hidden />
            <h2>{t.tips.solved(nameOf(page), page.solved)}</h2>
            <Go kind="go" icon={Send} about={nameOf(page)} href={to.check(page.place)}>
              {t.check.checkAndPublish}
            </Go>
          </section>
        ))}
      {failed.map(({ type }) => (
        <section key={type} className="msg below">
          <CircleAlert className="ic bad" aria-hidden />
          <p role="alert">{t.tips.failed(labelOfList(type))}</p>
          <Action icon={RotateCw} about={labelOfList(type)} onPress={() => void report.readMore(type)}>
            {t.tips.again}
          </Action>
        </section>
      ))}
      {unfinished.map(({ type, count: checked }) => (
        <section key={type} className="msg below">
          <Info className="ic" aria-hidden />
          <p>{t.tips.checked(labelOfList(type), checked)}</p>
          <Action about={labelOfList(type)} onPress={() => void report.readMore(type)}>
            {t.tips.more}
          </Action>
        </section>
      ))}
      <details className="more what">
        <summary>
          <Info className="ic" aria-hidden />
          {t.tips.what}
        </summary>
        <div>
          {t.tips.whatText.map((text) => (
            <p key={text}>{text}</p>
          ))}
          {help && <p>{t.tips.ask(help.name)}</p>}
        </div>
      </details>
    </>
  );
}

function TipRow({ page, name, tip }: { page: PageTips; name: string; tip: Tip }) {
  const { config, t } = useSetup();
  const other = splitPath(tip.path);
  const path = other?.path ?? tip.path;
  // The row that a translation is for isn't known here, so only the name of the whole list.
  const field = config.types[page.place.type]?.fields[path.split('.')[1] ?? ''];
  const part = tip.code === 'not-translated' ? '' : (field?.label ?? t.edit.title);
  const where = [[part, placeOf(t, tip)].filter(Boolean).join(', '), other && languageName(t, other.language)].filter(Boolean).join(' · ');
  return (
    <li className="tip">
      <Lightbulb className="ic" aria-hidden />
      <div>
        <h3>{says(t, tip)}</h3>
        <p className="soft">{where}</p>
        <Why tip={tip} />
      </div>
      <Go icon={Pencil} about={`${name}, ${where}`} href={hrefOf(page.place, tip)}>
        {t.tips.fix[tip.code]}
      </Go>
    </li>
  );
}

