import { CircleCheck, CircleDot, ExternalLink, EyeOff, Send } from 'lucide-react';
import { useEffect, useRef } from 'react';
import type { Page, PageState } from './editing.ts';
import { to } from './route.ts';
import { useSetup } from './setup.ts';
import { Go, plural, Title, usePage } from './ui.tsx';

export function Pages({ pages, published }: { pages: Page[]; published: string | undefined }) {
  return (
    <>
      <div className="head">
        <Title>Pages</Title>
      </div>
      {published && <Published name={published} />}
      <div className="sheet">
        <div className="cols" aria-hidden="true">
          <span>Page</span>
          <span>Status</span>
          <span>Last published</span>
        </div>
        <ul className="pages" aria-label="Your pages">
          {pages.map((page) => (
            <Row key={page.name} page={page} />
          ))}
        </ul>
      </div>
    </>
  );
}

function Row({ page }: { page: Page }) {
  const { config } = useSetup();
  const state = usePage(page);
  const type = config.types[page.name];
  return (
    <li>
      <a className="row" href={to.edit(page.name)}>
        <div>
          <h2>{type?.label}</h2>
          {type?.about && <p>{type.about}</p>}
        </div>
        {state.loaded ? <Status {...state} /> : <span className="stat">Loading…</span>}
        {state.publishedAt && (
          <span className="when">
            <span className="hide">Last published: </span>
            {state.publishedAt.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })}
          </span>
        )}
      </a>
      {state.loaded && state.changes.length > 0 && (
        <Go href={to.check(page.name)} icon={Send} about={type?.label ?? ''}>
          Check and publish
        </Go>
      )}
    </li>
  );
}

export function Status({ live, changes }: Pick<PageState, 'live' | 'changes'>) {
  const [Icon, text] = !live
    ? [EyeOff, 'Not on your website']
    : changes.length > 0
      ? [CircleDot, `${plural(changes.length, 'change')} not published`]
      : [CircleCheck, 'On your website'];
  return (
    <span className={`stat ${live && changes.length === 0 ? '' : 'new'}`}>
      <Icon className="ic" aria-hidden />
      {text}
    </span>
  );
}

function Published({ name }: { name: string }) {
  const { config, website } = useSetup();
  const type = config.types[name];
  const message = useRef<HTMLHeadingElement>(null);
  // Runs after the heading of the screen took the focus, so this is what gets read out.
  useEffect(() => message.current?.focus(), []);
  return (
    <section className="msg">
      <CircleCheck className="ic" aria-hidden />
      <h2 ref={message} tabIndex={-1}>
        {type?.label} is published
      </h2>
      {type?.path && (
        <Go href={new URL(type.path, website).href} icon={ExternalLink} outside>
          See it
        </Go>
      )}
    </section>
  );
}
