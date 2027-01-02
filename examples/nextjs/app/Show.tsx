/** What each kind of page looks like. This is your design, and Lampion knows nothing about it. */
import { DAYS, phoneLink, type Item } from '@lampion-cms/core';
import type { ForMember } from '@lampion-cms/next';
import { Form } from '@lampion-cms/next/form';
import Link from 'next/link';
import type config from '../../bike-shop/lampion.config.ts';
import { wordsIn } from '../../no-framework/words.ts';
import { lampion } from '../lampion.ts';

type Types = (typeof config)['types'];
type Shown = Item<Types>;
const { FileLink, Photo, RichText, StructuredData } = lampion;

/** `member` is only there for a page that only members may see. */
export function Show({ item, member }: { item: Shown; member?: ForMember<Types> }) {
  const words = wordsIn(item.language);
  return (
    <>
      <StructuredData item={item} />
      <Languages item={item} />
      <section className="hero">
        <div>
          <h1>{'heading' in item.fields ? item.fields.heading : item.title}</h1>
          <Fact item={item} />
          {(item.type === 'home' || item.type === 'repairs' || item.type === 'bikesPage' || item.type === 'clubPage') && <p>{item.fields.text}</p>}
          {item.type === 'contact' && <Contact item={item} />}
          {'leaflet' in item.fields && item.fields.leaflet && (
            <p><a href={lampion.fileAddress(item.fields.leaflet) ?? undefined}>{item.fields.leaflet.label || 'Leaflet'}</a></p>
          )}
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
          <h2>{words.prices}</h2>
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
      {item.type === 'home' && <Reviews language={item.language} />}
      {item.type === 'contact' && <Hours item={item} />}
      {item.type === 'contact' && (
        <>
          <h2>{words.write}</h2>
          <Form {...lampion.form('contact', item.language)} className="form" />
        </>
      )}
      {item.type === 'newsPage' && <List type="news" language={item.language} />}
      {item.type === 'bikesPage' && <List type="bikes" language={item.language} />}
      {item.type === 'clubPage' && member && <List type="clubRides" language={item.language} from={member} />}
    </>
  );
}

/** The same page in the other languages that it is in. */
function Languages({ item }: { item: Shown }) {
  const others = item.languages.filter(({ language, path }) => language !== item.language && path !== null);
  if (others.length === 0) return null;
  const { languageName } = lampion.formats(item.language);
  return (
    <nav className="languages" aria-label={wordsIn(item.language).languages}>
      {others.map(({ language, path }) => (
        <Link key={language} href={path!} lang={language} hrefLang={language}>{languageName(language)}</Link>
      ))}
    </nav>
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

type From = Pick<ForMember<Types>, 'many'>;
/** `lampion` knows what everyone may see, and `from` what this member may see. */
async function List({ type, language, from = lampion }: { type: 'news' | 'bikes' | 'clubRides'; language: string; from?: From }) {
  const items: Shown[] = await from.many(type, { language });
  if (items.length === 0) return <p>{wordsIn(language).nothing}</p>;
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

/** Without a page of their own. In a preview, `many` also gives the ones that aren't published yet. */
async function Reviews({ language }: { language: string }) {
  const reviews = await lampion.many('reviews', { language });
  if (reviews.length === 0) return null;
  return (
    <section>
      <h2>{wordsIn(language).reviews}</h2>
      {reviews.map(({ id, title, fields }) => (
        <figure key={id}>
          <blockquote>{fields.text}</blockquote>
          <figcaption>{title}</figcaption>
        </figure>
      ))}
    </section>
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
  const words = wordsIn(item.language);
  const { hours } = item.fields;
  if (DAYS.every((day) => hours[day].length === 0)) return null;
  return (
    <>
      <h2>{words.hours}</h2>
      <dl>
        {DAYS.map((day) => (
          <div key={day}>
            <dt>{formats.day(day)}</dt>
            <dd>{hours[day].map(({ from, to }) => words.times(formats.time(from), formats.time(to))).join(', ') || words.closed}</dd>
          </div>
        ))}
      </dl>
    </>
  );
}
