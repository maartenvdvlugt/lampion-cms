/** Email addresses, phone numbers and postal addresses. */
import { isObject, type Problem } from './problems.ts';

const EMAIL = /^[^\s@<>"]+@[^\s@<>"]+\.[^\s@<>"]+$/;
const PHONE = /^\+?[0-9(][0-9 ()./-]{2,30}$/;
/** The same two, for the `pattern` of an input. Browsers want more signs escaped there. */
export const EMAIL_PATTERN = '[^\\s@<>"]+@[^\\s@<>"]+\\.[^\\s@<>"]+';
export const PHONE_PATTERN = '\\+?[0-9\\(][0-9 \\(\\).\\/\\-]{2,30}';

/** No real address is longer. Without this, the pattern takes minutes on a very long text. */
export const MAX_EMAIL = 254;

export const isEmail = (value: string): boolean => value.length <= MAX_EMAIL && EMAIL.test(value);
/** Stricter: one ordinary address that can't change the meaning of an email's header. For where we send something. */
export const isPlainEmail = (value: string): boolean =>
  value.length <= MAX_EMAIL && /^[A-Za-z0-9.!#$%&'*+/=?^_`{|}~-]{1,64}@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)+$/.test(value);
export const isPhone = (value: string): boolean => PHONE.test(value) && value.replace(/\D/g, '').length >= 3;

/**
 * The link behind a phone number: "+31 (0)20 555 0142" becomes "tel:+31205550142".
 * A number without a country code only works inside that country.
 */
export function phoneLink(phone: string): string {
  const international = /^(?:\+|00)/.test(phone.trim());
  const digits = (international ? phone.replace(/\(0\)/, '') : phone).replace(/\D/g, '');
  return `tel:${international ? `+${digits.replace(/^00/, '')}` : digits}`;
}

export interface Address {
  /** Street and number. Can have more lines, such as the name of a building. */
  street: string;
  postalCode: string;
  city: string;
  /** A state or province, in countries where it is part of an address. */
  region: string;
  /** Two letters, such as "NL". Empty means the country of the website. */
  country: string;
}

/** Codes that JavaScript has a name for, but that aren't a country you can send a letter to. */
const NOT_A_COUNTRY = ['AC', 'CP', 'CQ', 'DG', 'EA', 'EU', 'EZ', 'IC', 'QO', 'TA', 'UN', 'XA', 'XB', 'ZZ'];

const nameOf = (country: string, language: string): string | undefined =>
  new Intl.DisplayNames([language], { type: 'region', fallback: 'none' }).of(country);

export const isCountry = (code: string): boolean =>
  /^[A-Z]{2}$/.test(code) &&
  !NOT_A_COUNTRY.includes(code) &&
  // Old codes, such as "DD", turn into the code of today.
  new Intl.Locale(`und-${code}`).region === code &&
  nameOf(code, 'en') !== undefined;

/** Every country with its name in a language, from A to Z. For a list to choose from. */
export function countries(language: string): { code: string; name: string }[] {
  const letters = [...'ABCDEFGHIJKLMNOPQRSTUVWXYZ'];
  return letters
    .flatMap((first) => letters.map((second) => first + second))
    .filter(isCountry)
    .map((code) => ({ code, name: nameOf(code, language) ?? code }))
    .sort((a, b) => a.name.localeCompare(b.name, language));
}

export function parseAddress(raw: unknown, path: string, problems: Problem[]): Address | null {
  if (raw === null || raw === undefined || raw === '') return null;
  if (!isObject(raw)) {
    problems.push({ path, code: 'wrong-kind' });
    return null;
  }
  const text = (name: keyof Address) => (typeof raw[name] === 'string' ? raw[name] : '');
  const address: Address = {
    street: text('street'),
    postalCode: text('postalCode'),
    city: text('city'),
    region: text('region'),
    country: text('country'),
  };
  // Only a country isn't an address yet.
  if ([address.street, address.postalCode, address.city, address.region].every((part) => part.trim() === '')) {
    return null;
  }
  if (address.city.trim() === '') problems.push({ path: `${path}.city`, code: 'required' });
  if (address.country !== '' && !isCountry(address.country)) {
    problems.push({ path: `${path}.country`, code: 'not-an-option' });
    address.country = '';
  }
  return address;
}

/** Countries that write the postal code after the city. Everywhere else it comes first. */
const CITY_COMMA_REGION = ['US'];
const CITY_REGION_CODE = ['CA', 'AU'];
const CITY_CODE = ['NZ', 'IN', 'SG', 'ZA'];
const CODE_ON_ITS_OWN_LINE = ['GB', 'IE'];
/** These start with the largest part, when written in their own script. */
const LARGEST_FIRST = ['CN', 'JP', 'KR', 'TW'];
const EAST_ASIAN = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}]/u;

/** An address in the order of its own country, one line each. The country is left out for people who are there. */
export function addressLines(address: Address, here: string | undefined, language: string): string[] {
  const { street, postalCode: code, city, region, country } = address;
  const join = (...parts: string[]) => parts.map((part) => part.trim()).filter((part) => part !== '').join(' ');
  const streets = street.split('\n');

  const lines =
    LARGEST_FIRST.includes(country) && EAST_ASIAN.test(city) ? [code, join(region, city), ...streets]
    : CITY_COMMA_REGION.includes(country) ? [...streets, [city.trim(), join(region, code)].filter(Boolean).join(', ')]
    : CITY_REGION_CODE.includes(country) ? [...streets, join(city, region, code)]
    : CITY_CODE.includes(country) ? [...streets, join(city, code), region]
    : CODE_ON_ITS_OWN_LINE.includes(country) ? [...streets, city, region, code]
    : [...streets, join(code, city), region];
  if (country !== '' && country !== here) lines.push(nameOf(country, language) ?? country);
  return lines.map((line) => line.trim()).filter((line) => line !== '');
}
