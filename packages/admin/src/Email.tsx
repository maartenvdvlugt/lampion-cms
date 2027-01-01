/** The words of one email of the website. An owner changes them, and sees what people get. */
import {
  EMAIL_COLOR, EMAIL_LENGTHS, EMAIL_PARTS, EMAIL_SERVICES, emailStyles, formatsOf, languagesOf, paragraphsOf, parseWords, sameLanguage,
  templateId, wordsFor, type EmailName, type EmailWords,
} from '@lampion-cms/core';
import { ArrowLeft, Check, Send, Undo2 } from 'lucide-react';
import { useEffect, useId, useState } from 'react';
import { Input, Label, TextArea, TextField } from 'react-aria-components';
import { forgetWords, saveWords, sendEmail, watchWords } from './emails.ts';
import { to } from './route.ts';
import { useMe, useSetup } from './setup.ts';
import { LANGUAGES } from './texts.ts';
import { Action, Explain, Go, Loading, Title } from './ui.tsx';

/** What someone typed and didn't use yet. Stays when they look at another screen. */
const typed = new Map<string, EmailWords>();

export function EmailScreen({ name }: { name: EmailName }) {
  const { config, db, t } = useSetup();
  const site = languagesOf(config);
  // The admin has languages that the website may not have.
  const languages = [...site, ...LANGUAGES.filter((one) => !site.some((other) => sameLanguage(one, other)))];
  const [language, setLanguage] = useState(site[0]!);
  const [own, setOwn] = useState<Record<string, unknown>>();
  useEffect(() => watchWords(db, setOwn), [db]);
  const id = useId();
  return (
    <>
      <div className="head">
        <Title>{t.emails.name[name]}</Title>
        <Go href={to.settings} icon={ArrowLeft} kind="text">{t.settings.title}</Go>
      </div>
      <p className="soft">{t.emails.when[name]}</p>
      <div className="lab pickone">
        <label htmlFor={id}>{t.emails.language}</label>
        <select id={id} value={language} onChange={(event) => setLanguage(event.target.value)}>
          {languages.map((one) => (
            <option key={one} value={one} lang={one}>{formatsOf(config, one).languageName(one)}</option>
          ))}
        </select>
      </div>
      {own ? <Words key={templateId(name, language)} {...{ name, language, own }} /> : <Loading />}
    </>
  );
}

function Words({ name, language, own }: { name: EmailName; language: string; own: Record<string, unknown> }) {
  const { config, db, t } = useSetup();
  const { emails: e } = t;
  const { uid } = useMe();
  const id = templateId(name, language);
  const isOwn = parseWords(own[id]) !== null;
  /** What people get now. */
  const now = wordsFor(config, name, language, own).words;
  const [words, setWords] = useState<EmailWords>(typed.get(id) ?? now);
  const [busy, setBusy] = useState(false);
  const [told, tell] = useState<{ text: string; failed: boolean }>();
  const ready = parseWords(words);
  const isChanged = EMAIL_PARTS.some((part) => words[part] !== now[part]);
  const service = EMAIL_SERVICES[config.plugins!.email!.service];

  useEffect(() => {
    if (isChanged) typed.set(id, words);
    else typed.delete(id);
    if (!isChanged) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    addEventListener('beforeunload', warn);
    return () => removeEventListener('beforeunload', warn);
  }, [id, words, isChanged]);

  const act = async (what: () => Promise<string>) => {
    setBusy(true);
    tell(undefined);
    await what().then((text) => tell({ text, failed: false }), (error: unknown) => tell({ text: error instanceof Told ? error.message : t.settings.failed, failed: true }));
    setBusy(false);
  };
  const use = () =>
    act(async () => {
      if (!ready) throw new Told(e.incomplete);
      await saveWords(db, uid, name, language, ready);
      setWords(ready);
      return e.used;
    });
  const reset = () =>
    act(async () => {
      await forgetWords(db, name, language);
      const { [id]: _, ...others } = own;
      setWords(wordsFor(config, name, language, others).words);
      return e.standardBack;
    });
  const test = () =>
    act(async () => {
      const problem = await sendEmail(db, { kind: 'test', uid, language, name });
      if (problem) throw new Told(t.plugins.problem[problem](service));
      return e.testSent;
    });

  return (
    <div className="mail">
      <form
        className="form"
        onSubmit={(event) => {
          event.preventDefault();
          void use();
        }}
      >
        {EMAIL_PARTS.map((part) => (
          <TextField key={part} name={part} value={words[part]} onChange={(text) => setWords({ ...words, [part]: text })} maxLength={EMAIL_LENGTHS[part]} isRequired={part !== 'after'} lang={language}>
            <Label>{e.part[part]}</Label>
            {part === 'text' || part === 'after' ? <TextArea className="in" dir="auto" rows={3} /> : <Input className="in" dir="auto" />}
          </TextField>
        ))}
        <p role={told?.failed ? 'alert' : 'status'} className={told?.failed ? 'err' : 'soft'}>{told?.text}</p>
        <div className="acts">
          <Action kind="go" type="submit" icon={Check} isPending={busy} isDisabled={!isChanged}>{e.use}</Action>
          {isOwn && <Action icon={Undo2} isPending={busy} onPress={() => void reset()}>{e.standard}</Action>}
          {/* A test has what is stored, and not what someone is typing. */}
          {!isChanged && <Action icon={Send} isPending={busy} onPress={() => void test()}>{e.test}</Action>}
        </div>
      </form>
      <section aria-label={e.preview}>
        <div className="lab">
          <h2>{e.preview}</h2>
          <Explain about={e.preview}>{e.previewWhy}</Explain>
        </div>
        <Look words={words} language={language} />
      </section>
    </div>
  );
}
class Told extends Error {}

/** The same parts and styles as `emailHtml`, made by React, so that nothing typed here becomes HTML. */
function Look({ words, language }: { words: EmailWords; language: string }) {
  const { config } = useSetup();
  const styles = emailStyles(config.plugins?.email?.color ?? EMAIL_COLOR);
  const paragraphs = (text: string, style: typeof styles.text | typeof styles.after) =>
    paragraphsOf(text).map((lines, at) => (
      <p key={at} style={{ ...style, whiteSpace: 'pre-line' }}>{lines.join('\n')}</p>
    ));
  return (
    <div className="look" lang={language}>
      <p className="subject" dir="auto"><b>{words.subject}</b></p>
      <div style={styles.page}>
        <div style={styles.sheet} dir="auto">
          <p style={styles.site}>{config.site.name}</p>
          {paragraphs(words.text, styles.text)}
          <span style={styles.button}>{words.button}</span>
          {paragraphs(words.after, styles.after)}
        </div>
      </div>
    </div>
  );
}
