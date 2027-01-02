/** What each kind of page looks like. This is your design: change anything you like. */
import { DAYS, phoneLink, type Item, type OpeningHours } from '@lampion-cms/core';
import type { Reader } from '@lampion-cms/next';
import Link from 'next/link';
import type config from '../lampion.config.ts';
import { lampion } from '../lampion.ts';

type Types = (typeof config)['types'];
type Shown = Item<Types>;
interface Props {
  item: Shown;
  /** For reading other content. In a preview, it also has what isn't published yet. */
  from?: Reader<Types>;
}
const { Photo, RichText, StructuredData } = lampion;

export function Show({ item, from = lampion }: Props) {
  return (
    <>
      <StructuredData item={item} />
      <h1>{'heading' in item.fields ? item.fields.heading : item.title}</h1>
      <Content item={item} from={from} />
    </>
  );
}

function Content({ item, from }: Required<Props>) {
  const { date } = lampion.formats(item.language);
  // After `case`, TypeScript knows which fields there are.
  switch (item.type) {
    case 'home':
      return <p>{item.fields.text}</p>;
    case 'about':
      return <RichText blocks={item.fields.text} />;
    case 'contact':
      return (
        <>
          {item.fields.phone && <p><a href={phoneLink(item.fields.phone)}>{item.fields.phone}</a></p>}
          {item.fields.email && <p><a href={`mailto:${item.fields.email}`}>{item.fields.email}</a></p>}
          <Hours hours={item.fields.hours} language={item.language} />
        </>
      );
    case 'newsPage':
      return <News from={from} />;
    case 'news':
      return (
        <>
          {item.fields.date && <p><time dateTime={item.fields.date}>{date(item.fields.date)}</time></p>}
          <Photo image={item.fields.photo} first />
          <RichText blocks={item.fields.text} />
          {item.fields.author && <p>{item.fields.author}</p>}
        </>
      );
  }
}

async function News({ from }: Pick<Required<Props>, 'from'>) {
  const posts = await from.many('news');
  if (posts.length === 0) return <p>No news yet.</p>;
  return (
    <ul className="items">
      {posts.map((post) => (
        <li key={post.id}>
          <h2><Link href={post.path ?? '/'}>{post.title}</Link></h2>
          {post.fields.date && <p>{lampion.formats(post.language).date(post.fields.date)}</p>}
        </li>
      ))}
    </ul>
  );
}

function Hours({ hours, language }: { hours: OpeningHours; language: string }) {
  const { day: nameOf, time } = lampion.formats(language);
  if (DAYS.every((day) => hours[day].length === 0)) return null;
  return (
    <>
      <h2>Opening hours</h2>
      <dl>
        {DAYS.map((day) => (
          <div key={day}>
            <dt>{nameOf(day)}</dt>
            <dd>{hours[day].map(({ from, to }) => `${time(from)} to ${time(to)}`).join(', ') || 'closed'}</dd>
          </div>
        ))}
      </dl>
    </>
  );
}
