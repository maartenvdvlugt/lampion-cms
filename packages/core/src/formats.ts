/** Dates, times, numbers and prices the way people in a language and region write them. */
import type { Config } from './config.ts';
import { addressLines, type Address } from './contact.ts';
import { DAYS, type Day, type Price } from './fields.ts';
import { countryOf, localeOf } from './languages.ts';

export interface Formats {
  /** '2027-01-31', the value of a date field, becomes "31 January 2027". */
  date: (value: string, options?: Intl.DateTimeFormatOptions) => string;
  /** '2027-05-01T19:30' becomes "1 May 2027 at 19:30". The time is the one at the place itself. */
  dateTime: (value: string, options?: Intl.DateTimeFormatOptions) => string;
  /** A moment, such as when something was published, in the time zone of the website. */
  moment: (value: Date, options?: Intl.DateTimeFormatOptions) => string;
  /** '17:30' becomes "5:30 PM" where people write it like that. */
  time: (value: string) => string;
  day: (value: Day, style?: 'long' | 'short') => string;
  number: (value: number, options?: Intl.NumberFormatOptions) => string;
  price: (value: Price) => string;
  /** An address, one line each, in the order of its own country. With the country for visitors from elsewhere. */
  address: (value: Address) => string[];
  /** The name of a language in that language itself, for the menu to switch: "Deutsch". */
  languageName: (language: string) => string;
}

export function formatsOf(config: Config, language: string): Formats {
  const locale = localeOf(config, language);
  const timeZone = config.site.otherLanguages?.[language]?.timeZone ?? config.site.timeZone;
  const write = (date: Date, options: Intl.DateTimeFormatOptions) =>
    new Intl.DateTimeFormat(locale, options).format(date);
  return {
    // A date has no time zone. Without UTC it would be a day earlier in America.
    date: (value, options = { dateStyle: 'long' }) =>
      write(new Date(`${value}T00:00:00Z`), { ...options, timeZone: 'UTC' }),
    dateTime: (value, options = { dateStyle: 'long', timeStyle: 'short' }) =>
      write(new Date(`${value}:00Z`), { ...options, timeZone: 'UTC' }),
    moment: (value, options = { dateStyle: 'long' }) => write(value, { ...(timeZone && { timeZone }), ...options }),
    time: (value) => write(new Date(`2027-01-04T${value}:00Z`), { timeStyle: 'short', timeZone: 'UTC' }),
    // 4 January 2027 is a Monday.
    day: (value, style = 'long') =>
      write(new Date(Date.UTC(2027, 0, 4 + DAYS.indexOf(value))), { weekday: style, timeZone: 'UTC' }),
    number: (value, options) => new Intl.NumberFormat(locale, options).format(value),
    price: ({ amount, currency }) =>
      new Intl.NumberFormat(locale, { style: 'currency', currency, trailingZeroDisplay: 'stripIfInteger' }).format(amount),
    address: (value) =>
      addressLines(
        { ...value, country: value.country || (countryOf(config, config.site.language) ?? '') },
        countryOf(config, language),
        locale,
      ),
    languageName: (other) => {
      const name = new Intl.DisplayNames(other, { type: 'language', languageDisplay: 'standard' }).of(other) ?? other;
      return name.charAt(0).toLocaleUpperCase(other) + name.slice(1);
    },
  };
}
