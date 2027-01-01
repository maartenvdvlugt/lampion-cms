/**
 * Tells search engines and AI assistants what an item is: a product with a price, or an
 * event with a place. It is invisible text in the page, in the words of schema.org.
 */
import type { Describes } from './describes.ts';
import type { Config, ContentType } from './config.ts';
import { type Address } from './contact.ts';
import { DAYS, type Field, type OpeningHours, type ValueOf } from './fields.ts';
import type { Item } from './items.ts';
import { safeLink } from './links.ts';
import type { Image } from './media.ts';
import { momentOf, withOffset } from './moments.ts';
import { countryOf } from './languages.ts';

const AVAILABILITY: Record<string, string> = {
  inStock: 'https://schema.org/InStock',
  soldOut: 'https://schema.org/SoldOut',
  onOrder: 'https://schema.org/BackOrder',
};
const STATUS: Record<string, string> = {
  cancelled: 'https://schema.org/EventCancelled',
  postponed: 'https://schema.org/EventPostponed',
};

type Data = { [name: string]: unknown };

/** Leaves out everything that is empty, because search engines see that as a mistake. */
const filled = (data: Data): Data | undefined => {
  const parts = Object.entries(data).filter(([, value]) => value !== undefined && value !== null && value !== '');
  return parts.some(([name]) => name !== '@type') ? Object.fromEntries(parts) : undefined;
};

export interface StructuredDataOptions {
  /** Gives the full address of a photo in Firebase Storage. Without it, those are left out. */
  addressOfUpload?: (path: string) => string;
}

/**
 * The text to put in `<script type="application/ld+json">`, or null when there is nothing to tell.
 * It can't close the script, whatever an editor typed. Only for public items on the website.
 */
export function structuredData(config: Config, item: Item, options: StructuredDataOptions = {}): string | null {
  const type: ContentType | undefined = config.types[item.type];
  if (type?.describes === undefined || item.audience !== 'public') return null;
  const data = describe(config, type.describes, type, item, options);
  if (data === null) return null;
  return inScript(data);
}

/** For the home page: the name that Google shows above the address in its results. */
export const websiteData = ({ site }: Config): string =>
  inScript({ '@type': 'WebSite', name: site.name, url: new URL('/', site.url).href });

const inScript = (data: Data): string =>
  JSON.stringify({ '@context': 'https://schema.org', ...filled(data) }).replace(/</g, '\\u003c');

function describe(
  config: Config,
  what: Describes,
  type: ContentType,
  item: Item,
  { addressOfUpload }: StructuredDataOptions,
): Data | null {
  const full = (address: string) => new URL(address, config.site.url).href;
  /** The value of a field, when it has the kind we expect. A developer can have another field with that name. */
  const value = <K extends Field['kind']>(name: string, kind: K): ValueOf<Extract<Field, { kind: K }>> | undefined =>
    type.fields[name]?.kind === kind
      ? (item.fields as Record<string, ValueOf<Extract<Field, { kind: K }>>>)[name]
      : undefined;

  const url = item.path === null ? undefined : full(item.path);
  const photo = value('photo', 'image') as Image | null | undefined;
  const image =
    !photo ? undefined
    : photo.source === 'address' ? full(photo.address)
    : addressOfUpload?.(photo.path);
  const common = { name: item.title, url, image, description: item.description };

  const address = (place: Address | null | undefined) =>
    place && filled({
      '@type': 'PostalAddress',
      streetAddress: place.street.split('\n').map((line) => line.trim()).filter(Boolean).join(', '),
      postalCode: place.postalCode,
      addressLocality: place.city,
      addressRegion: place.region,
      addressCountry: place.country || countryOf(config, config.site.language),
    });
  const offer = (more: Data) => {
    const price = value('price', 'price');
    return price ? filled({ '@type': 'Offer', price: price.amount, priceCurrency: price.currency, ...more }) : undefined;
  };
  const time = (dateTime: string | null | undefined) =>
    dateTime && (config.site.timeZone === undefined ? dateTime : withOffset(dateTime, config.site.timeZone));
  const author = value('author', 'text');
  const brand = value('brand', 'text');

  switch (what) {
    case 'blogPost':
      return {
        '@type': 'BlogPosting',
        headline: item.title,
        url,
        image,
        description: item.description,
        inLanguage: item.language,
        datePublished: value('date', 'date'),
        author: author && { '@type': 'Person', name: author },
      };
    case 'product':
      return {
        '@type': 'Product',
        ...common,
        brand: brand && { '@type': 'Brand', name: brand },
        offers: offer({ url, availability: AVAILABILITY[value('availability', 'choice') ?? ''] }),
      };
    case 'event': {
      const [start, end] = [value('start', 'dateTime'), value('end', 'dateTime')];
      // Without a start it isn't an event yet.
      if (!start) return null;
      const zone = config.site.timeZone ?? 'UTC';
      return {
        '@type': 'Event',
        ...common,
        startDate: time(start),
        endDate: end && momentOf(end, zone) > momentOf(start, zone) ? time(end) : undefined,
        eventStatus: STATUS[value('status', 'choice') ?? ''],
        location: filled({ '@type': 'Place', name: value('place', 'text'), address: address(value('address', 'address')) }),
        offers: offer({ url: safeLink(value('tickets', 'link')?.href) ?? url }),
      };
    }
    case 'teamMember':
      return {
        '@type': 'Person',
        ...common,
        jobTitle: value('role', 'text'),
        email: value('email', 'email'),
        telephone: value('phone', 'phone'),
        worksFor: { '@type': 'Organization', name: config.site.name, url: config.site.url },
      };
    case 'location':
      return {
        '@type': 'LocalBusiness',
        ...common,
        // A single contact page is called "Contact", but the shop isn't.
        name: type.amount === 'one' ? config.site.name : item.title,
        address: address(value('address', 'address')),
        telephone: value('phone', 'phone'),
        email: value('email', 'email'),
        openingHoursSpecification: openingHours(value('hours', 'openingHours')),
      };
  }
}

/** Days with the same times together. Nothing at all when no day has times, because that is an empty field. */
function openingHours(week: OpeningHours | undefined): Data[] | undefined {
  if (week === undefined || DAYS.every((day) => week[day].length === 0)) return undefined;
  const days = new Map<string, string[]>();
  for (const day of DAYS) {
    // This is how Google wants to see a day on which it is closed.
    const times = week[day].length === 0 ? [{ from: '00:00', to: '00:00' }] : week[day];
    for (const { from, to } of times) {
      const key = `${from} ${to}`;
      const name = `${day[0]?.toUpperCase()}${day.slice(1)}`;
      const same = days.get(key);
      if (same) same.push(name);
      else days.set(key, [name]);
    }
  }
  return [...days].map(([times, dayOfWeek]) => {
    const [opens, closes] = times.split(' ');
    return { '@type': 'OpeningHoursSpecification', dayOfWeek, opens, closes };
  });
}
