/** The website with something visitors don't see: changes that aren't published, or an old version. */
import { givePreview, type PreviewContent, type Version } from '@lampion-cms/core';
import { ExternalLink, Eye, Send } from 'lucide-react';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import type { Page } from './editing.ts';
import { to } from './route.ts';
import { useSetup } from './setup.ts';
import { momentOf } from './texts.ts';
import { Go, Loading, Title, usePage, WhenLoaded } from './ui.tsx';

/** A link to the preview while there is something to preview, and otherwise to the website. */
export function PreviewOr({ page, kind = 'plain', className }: { page: Page; kind?: 'plain' | 'text'; className?: string }) {
  const { config, website, t } = useSetup();
  const { changes, live } = usePage(page);
  const path = config.types[page.name]?.path;
  const look = { kind, ...(className && { className }) };
  // Content without an address of its own has nothing to show.
  if (path === undefined) return null;
  if (changes.length > 0) return <Go href={to.preview(page.name)} icon={Eye} {...look}>{t.preview.title}</Go>;
  return live ? <Go href={new URL(path, website).href} icon={ExternalLink} outside {...look}>{t.preview.view}</Go> : null;
}

export function Preview({ page }: { page: Page }) {
  const { t } = useSetup();
  return (
    <WhenLoaded page={page}>
      {() => (
        <Website page={page} title={t.preview.title} says={t.preview.notYet} give={() => page.preview()}>
          <Go href={to.check(page.name)} icon={Send}>
            {t.check.checkAndPublish}
          </Go>
          <Go href={to.edit(page.name)}>{t.check.keepEditing}</Go>
        </Website>
      )}
    </WhenLoaded>
  );
}

export function OldVersion({ page, id }: { page: Page; id: string }) {
  const { t } = useSetup();
  const [version, setVersion] = useState<Version | null>();
  useEffect(() => {
    page.version(id).then(setVersion, () => setVersion(null));
  }, [page, id]);
  const back = <Go href={to.history(page.name)}>{t.history.back}</Go>;
  if (version === undefined) return <Loading />;
  if (version === null) {
    return (
      <main className="door">
        <Title>{t.preview.gone}</Title>
        {back}
      </main>
    );
  }
  const { type, section, audience, slug, title, description, fields, translations } = version;
  const give = () => ({ id: page.name, data: { type, section, audience, slug, title, description, fields, translations } });
  return (
    <Website page={page} title={t.preview.old(momentOf(t, version.publishedAt))} says={t.preview.notVisible} give={give}>
      {back}
    </Website>
  );
}

interface WebsiteProps {
  page: Page;
  title: string;
  says: string;
  give: () => { id: string; data: PreviewContent };
  children: ReactNode;
}
function Website({ page, title, says, give, children }: WebsiteProps) {
  const { config, website, t } = useSetup();
  const frame = useRef<HTMLIFrameElement>(null);
  const [answer, setAnswer] = useState<'waiting' | 'asked' | 'silent'>('waiting');
  const address = new URL(config.types[page.name]?.path ?? '/', website).href;

  useEffect(() => {
    if (!frame.current) return;
    const stop = givePreview(frame.current, website, give, () => setAnswer('asked'));
    // Set here and not in the HTML, so the website never asks before we listen.
    frame.current.src = address;
    const timer = setTimeout(() => setAnswer((old) => (old === 'waiting' ? 'silent' : old)), 8000);
    return () => {
      stop();
      clearTimeout(timer);
    };
  }, [address, website]);

  return (
    <div className="preview">
      <header>
        <Eye className="ic" aria-hidden />
        <div>
          <Title>{title}</Title>
          <p>{says}</p>
        </div>
        {children}
      </header>
      {answer === 'silent' && (
        <p className="err" role="alert">
          {t.preview.silent}
        </p>
      )}
      {/* The website may run its own code, but can't send the admin to another address. */}
      <iframe ref={frame} title={t.preview.of(title, config.types[page.name]?.label ?? page.name)} sandbox="allow-scripts allow-same-origin allow-forms allow-popups" />
    </div>
  );
}
