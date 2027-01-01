/** What each kind of page looks like. This is your design, and Lampion knows nothing about it. */
import { DAYS, phoneLink, type Item } from '@lampion-cms/core';
import type { ForMember } from '@lampion-cms/next';
import Link from 'next/link';
import type config from '../../bike-shop/lampion.config.ts';
import { lampion } from '../lampion.ts';

type Types = (typeof config)['types'];
type Shown = Item<Types>;
const { FileLink, Photo, RichText, StructuredData } = lampion;

/** `member` is only there for a page that only members may see. */
export function Show({ item, member }: { item: Shown; member?: ForMember<Types> }) {
  return (
    <>
      <StructuredData item={item} />
      <section className="hero">
        <div>
          <h1>{'heading' in item.fields ? item.fields.heading : item.title}</h1>
          <Fact item={item} />
          {(item.type === 'home' || item.type === 'repairs' || item.type === 'bikesPage' || item.type === 'clubPage') && <p>{item.fields.text}</p>}
          {item.type === 'contact' && <Contact item={item} />}
        </div>
        {'photo' in item.fields && <Photo image={item.fields.photo} first />}
      </section>
      {(item.type === 'about' || item.type === 'news' || item.type === 'bikes' || item.type === 'clubRides') && (
        <article>
          <RichText blocks={item.fields.text} />
          {item.type === 'bikes' && <p><FileLink file={item.fields.leaflet} language={item.language} /></p>}
        </article>
      )}
      {item.type === 'repairs' && item.fields.prices.length > 0 && (
        <>
          <h2>What it costs</h2>
          <dl>
            {item.fields.prices.map(({ id, name, price }) => (
              <div key={id}>
                <dt>{name}</dt>
                <dd>{price}</dd>
              </div>
            ))}
          </dl>
        </>
      )}
      {item.type === 'contact' && <Hours item={item} />}
      {item.type === 'newsPage' && <List type="news" />}
      {item.type === 'bikesPage' && <List type="bikes" />}
      {item.type === 'clubPage' && member && <List type="clubRides" from={member} />}
    </>
  );
}

/** A date, a price or nothing. */
function Fact({ item }: { item: Shown }) {
  const formats = lampion.formats(item.language);
  if (item.type === 'news' && item.fields.date) {
    return <p><time dateTime={item.fields.date}>{formats.date(item.fields.date)}</time></p>;
  }
  if (item.type === 'bikes' && item.fields.price) return <p>{formats.price(item.fields.price)}</p>;
  return null;
}

/** `lampion` knows what everyone may see, and `from` what this member may see. */
async function List({ type, from = lampion }: { type: 'news' | 'bikes' | 'clubRides'; from?: Pick<ForMember<Types>, 'many'> }) {
  const items: Shown[] = await from.many(type);
  if (items.length === 0) return <p>Nothing here right now.</p>;
  return (
    <ul className="items">
      {items.map((item) => (
        <li key={item.id}>
          <h2><Link href={item.path ?? '/'}>{item.title}</Link></h2>
          <Fact item={item} />
        </li>
      ))}
    </ul>
  );
}

type ContactPage = Extract<Shown, { type: 'contact' }>;

function Contact({ item }: { item: ContactPage }) {
  const { address, phone, email } = item.fields;
  return (
    <>
      {address && <p>{lampion.formats(item.language).address(address).join('\n')}</p>}
      {phone && <p><a href={phoneLink(phone)}>{phone}</a></p>}
      {email && <p><a href={`mailto:${email}`}>{email}</a></p>}
    </>
  );
}

function Hours({ item }: { item: ContactPage }) {
  const formats = lampion.formats(item.language);
  const { hours } = item.fields;
  if (DAYS.every((day) => hours[day].length === 0)) return null;
  return (
    <>
      <h2>Opening hours</h2>
      <dl>
        {DAYS.map((day) => (
          <div key={day}>
            <dt>{formats.day(day)}</dt>
            <dd>{hours[day].map(({ from, to }) => `${formats.time(from)} to ${formats.time(to)}`).join(', ') || 'closed'}</dd>
          </div>
        ))}
      </dl>
    </>
  );
}
