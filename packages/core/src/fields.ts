/**
 * The kinds of fields a developer can use, and how each one reads stored data.
 *
 * The security rules don't look inside fields. So the website can't trust
 * them, and `parseFields` turns anything it gets into values of the right kind.
 */
import { isEmptyText, parseBlocks, uniqueId, type Block, type UsedIds } from './blocks.ts';
import { isEmail, isPhone, parseAddress, type Address } from './contact.ts';
import { safeLink } from './links.ts';
import { parseDownload, parseImage, type Download, type Image } from './media.ts';
import { isDate, isDateTime } from './moments.ts';
import { addAll, isObject, type Parsed, type Problem } from './problems.ts';

interface Base {
  /** What the editor sees. Use words your client uses, such as "Price list". */
  label: string;
  /** One sentence of help below the label. */
  hint?: string;
  /** The page can't be published while this is empty. */
  required?: boolean;
  /**
   * Whether each language or region can have its own value. Only matters with `otherLanguages`.
   *
   * Without it, texts can differ, and facts such as prices, dates and opening hours are the
   * same everywhere. A photo is the same, with its description translated. In a list the rows
   * are the same, and each field inside follows its own setting.
   */
  localized?: boolean;
}

export interface TextField extends Base {
  kind: 'text';
  maxLength?: number;
}
export interface LongTextField extends Base {
  kind: 'longText';
  maxLength?: number;
}
export interface RichTextField extends Base {
  kind: 'richText';
}
export interface ImageField extends Base {
  kind: 'image';
  /** The shape your design needs, such as "16:9". Helps the editor pick a photo. */
  shape?: `${number}:${number}`;
}
export interface FileField extends Base {
  kind: 'file';
}
export interface NumberField extends Base {
  kind: 'number';
  min?: number;
  max?: number;
}
/** An amount with a currency. Use `localized: true` for other prices per country. */
export interface PriceField extends Base {
  kind: 'price';
  min?: number;
  max?: number;
}
export interface YesNoField extends Base {
  kind: 'yesNo';
}
export interface DateField extends Base {
  kind: 'date';
}
/** A day with a time, such as when an event starts. */
export interface DateTimeField extends Base {
  kind: 'dateTime';
}
export interface EmailField extends Base {
  kind: 'email';
}
export interface PhoneField extends Base {
  kind: 'phone';
}
export interface AddressField extends Base {
  kind: 'address';
}
export interface ChoiceField<Option extends string = string> extends Base {
  kind: 'choice';
  /** What is stored, with the words the editor sees. */
  options: Readonly<Record<Option, string>>;
}
/** Any number of the options, such as the services of a project. */
export interface ChoicesField<Option extends string = string> extends Base {
  kind: 'choices';
  /** What is stored, with the words the editor sees. The website gets them in this order. */
  options: Readonly<Record<Option, string>>;
}
/** Points to other pages or items, such as related pages or the author of a post. */
export interface RelatedField<To extends string = string> extends Base {
  kind: 'related';
  /** The names of the types to choose from, such as `['news', 'repairs']`. */
  to: readonly To[];
  /** At most this many. Use 1 for a single one, such as an author. */
  max?: number;
}
export interface LinkField extends Base {
  kind: 'link';
}
export interface OpeningHoursField extends Base {
  kind: 'openingHours';
}
/** The fields that can also be used inside a list. */
export type SimpleField =
  | TextField
  | LongTextField
  | ImageField
  | FileField
  | NumberField
  | PriceField
  | YesNoField
  | DateField
  | DateTimeField
  | EmailField
  | PhoneField
  | AddressField
  | ChoiceField
  | ChoicesField
  | RelatedField
  | LinkField;

export interface ListField<Inner extends Record<string, SimpleField> = Record<string, SimpleField>>
  extends Base {
  kind: 'list';
  /** What one row is called, such as "price". For the button "Add a price". */
  itemLabel: string;
  fields: Inner;
}

export type Field = SimpleField | RichTextField | OpeningHoursField | ListField;
export type Fields = Readonly<Record<string, Field>>;

/** One function per kind, so your editor can suggest the options. */
export const field = {
  text: (options: Omit<TextField, 'kind'>): TextField => ({ kind: 'text', ...options }),
  longText: (options: Omit<LongTextField, 'kind'>): LongTextField => ({ kind: 'longText', ...options }),
  richText: (options: Omit<RichTextField, 'kind'>): RichTextField => ({ kind: 'richText', ...options }),
  image: (options: Omit<ImageField, 'kind'>): ImageField => ({ kind: 'image', ...options }),
  file: (options: Omit<FileField, 'kind'>): FileField => ({ kind: 'file', ...options }),
  number: (options: Omit<NumberField, 'kind'>): NumberField => ({ kind: 'number', ...options }),
  price: (options: Omit<PriceField, 'kind'>): PriceField => ({ kind: 'price', ...options }),
  yesNo: (options: Omit<YesNoField, 'kind'>): YesNoField => ({ kind: 'yesNo', ...options }),
  date: (options: Omit<DateField, 'kind'>): DateField => ({ kind: 'date', ...options }),
  dateTime: (options: Omit<DateTimeField, 'kind'>): DateTimeField => ({ kind: 'dateTime', ...options }),
  email: (options: Omit<EmailField, 'kind'>): EmailField => ({ kind: 'email', ...options }),
  phone: (options: Omit<PhoneField, 'kind'>): PhoneField => ({ kind: 'phone', ...options }),
  address: (options: Omit<AddressField, 'kind'>): AddressField => ({ kind: 'address', ...options }),
  choice: <const Option extends string>(
    options: Omit<ChoiceField<Option>, 'kind'>,
  ): ChoiceField<Option> => ({ kind: 'choice', ...options }),
  choices: <const Option extends string>(
    options: Omit<ChoicesField<Option>, 'kind'>,
  ): ChoicesField<Option> => ({ kind: 'choices', ...options }),
  related: <const To extends string>(options: Omit<RelatedField<To>, 'kind'>): RelatedField<To> => ({
    kind: 'related',
    ...options,
  }),
  link: (options: Omit<LinkField, 'kind'>): LinkField => ({ kind: 'link', ...options }),
  openingHours: (options: Omit<OpeningHoursField, 'kind'>): OpeningHoursField => ({
    kind: 'openingHours',
    ...options,
  }),
  list: <const Inner extends Record<string, SimpleField>>(
    options: Omit<ListField<Inner>, 'kind'>,
  ): ListField<Inner> => ({ kind: 'list', ...options }),
};

export interface Link {
  label: string;
  href: string;
}

/**
 * Where a page or item is. Not its title or address, because those can change. It can be taken off the
 * website later, so always ask for the item itself: `lampion.related`.
 */
export interface Related<To extends string = string> {
  type: To;
  id: string;
}

/** The currency is stored too, so a price never changes when the config does. */
export interface Price {
  amount: number;
  /** Such as "EUR". */
  currency: string;
}

export const DAYS = [
  'monday',
  'tuesday',
  'wednesday',
  'thursday',
  'friday',
  'saturday',
  'sunday',
] as const;
export type Day = (typeof DAYS)[number];
/** Times as "09:00". No times means closed. Two pairs means a break in between. */
/** When `to` is earlier than `from`, it closes the next day: 17:00 to 01:00. */
export type OpeningHours = Record<Day, { from: string; to: string }[]>;

/** The value your website gets for a field. */
export type ValueOf<F> = F extends ListField<infer Inner>
  ? ({ id: string } & { -readonly [Key in keyof Inner]: ValueOf<Inner[Key]> })[]
  : F extends ChoiceField<infer Option>
    ? Option | null
  : F extends ChoicesField<infer Option>
    ? Option[]
  : F extends RelatedField<infer To>
    ? Related<To>[]
    : F extends TextField | LongTextField | EmailField | PhoneField
      ? string
      : F extends RichTextField
        ? Block[]
        : F extends ImageField
          ? Image | null
          : F extends FileField
            ? Download | null
          : F extends NumberField
            ? number | null
            : F extends PriceField
              ? Price | null
            : F extends YesNoField
              ? boolean
              : F extends DateField | DateTimeField
                ? string | null
                : F extends AddressField
                  ? Address | null
                : F extends LinkField
                  ? Link | null
                  : F extends OpeningHoursField
                    ? OpeningHours
                    : never;

export type ValuesOf<F extends Fields> = { -readonly [Key in keyof F]: ValueOf<F[Key]> };

export const CURRENCY = /^[A-Z]{3}$/;
/** The same ids as in firestore.rules. */
const ID = /^[A-Za-z0-9_-]{1,64}$/;
/** The website asks for each of them. */
export const MAX_RELATED = 50;
const TIME = /^(?:[01][0-9]|2[0-3]):[0-5][0-9]$/;

function parseField(definition: Field, raw: unknown, path: string, problems: Problem[]): unknown {
  const problem = (code: Problem['code'], at = path) => problems.push({ path: at, code });
  const missing = raw === undefined || raw === null || raw === '';
  const required = (empty: boolean) => {
    if (empty && definition.required) problem('required');
  };

  switch (definition.kind) {
    case 'text':
    case 'longText': {
      if (!missing && typeof raw !== 'string') problem('wrong-kind');
      const value = typeof raw === 'string' ? raw : '';
      required(value.trim() === '');
      if (definition.maxLength !== undefined && value.length > definition.maxLength) {
        problem('too-long');
      }
      return value;
    }
    case 'email':
    case 'phone': {
      if (!missing && typeof raw !== 'string') problem('wrong-kind');
      const value = typeof raw === 'string' ? raw : '';
      required(value.trim() === '');
      if (value.trim() !== '' && definition.kind === 'email' && !isEmail(value.trim())) problem('bad-email');
      if (value.trim() !== '' && definition.kind === 'phone' && !isPhone(value.trim())) problem('bad-phone');
      return value;
    }
    case 'address': {
      const address = parseAddress(raw, path, problems);
      required(address === null);
      return address;
    }
    case 'richText': {
      const blocks = parseBlocks(raw, path);
      addAll(problems, blocks.problems);
      required(isEmptyText(blocks.value));
      return blocks.value;
    }
    case 'image': {
      required(missing);
      return parseImage(raw, path, problems);
    }
    case 'file': {
      required(missing);
      return parseDownload(raw, path, problems);
    }
    case 'number': {
      required(missing);
      if (missing) return null;
      if (typeof raw !== 'number' || !Number.isFinite(raw)) {
        problem('wrong-kind');
        return null;
      }
      if (raw < (definition.min ?? -Infinity) || raw > (definition.max ?? Infinity)) {
        problem('out-of-range');
      }
      return raw;
    }
    case 'price': {
      required(missing);
      if (missing) return null;
      if (!isObject(raw) || !Number.isFinite(raw.amount) || typeof raw.currency !== 'string' || !CURRENCY.test(raw.currency)) {
        problem('wrong-kind');
        return null;
      }
      const price = { amount: raw.amount as number, currency: raw.currency };
      if (price.amount < (definition.min ?? 0) || price.amount > (definition.max ?? Infinity)) {
        problem('out-of-range');
      }
      return price;
    }
    case 'yesNo': {
      if (!missing && typeof raw !== 'boolean') problem('wrong-kind');
      return raw === true;
    }
    case 'date': {
      required(missing);
      if (missing) return null;
      if (typeof raw === 'string' && isDate(raw)) return raw;
      problem('bad-date');
      return null;
    }
    case 'dateTime': {
      required(missing);
      if (missing) return null;
      if (typeof raw === 'string' && isDateTime(raw)) return raw;
      problem('bad-date');
      return null;
    }
    case 'choice': {
      required(missing);
      if (missing) return null;
      if (typeof raw === 'string' && Object.hasOwn(definition.options, raw)) return raw;
      problem('not-an-option');
      return null;
    }
    // An option or type that the developer removed just goes away. Nobody could see what to repair.
    case 'choices': {
      if (!missing && !Array.isArray(raw)) problem('wrong-kind');
      const chosen = new Set<unknown>(Array.isArray(raw) ? raw : []);
      const value = Object.keys(definition.options).filter((option) => chosen.has(option));
      required(value.length === 0);
      return value;
    }
    case 'related': {
      if (!missing && !Array.isArray(raw)) problem('wrong-kind');
      const seen = new Set<string>();
      const value = (Array.isArray(raw) ? raw : []).flatMap((one: unknown): Related[] => {
        if (!isObject(one) || typeof one.type !== 'string' || typeof one.id !== 'string') return [];
        if (!definition.to.includes(one.type) || !ID.test(one.id) || seen.has(one.id)) return [];
        seen.add(one.id);
        return [{ type: one.type, id: one.id }];
      });
      required(value.length === 0);
      if (value.length > (definition.max ?? MAX_RELATED)) problem('too-many');
      return value.slice(0, MAX_RELATED);
    }
    case 'link': {
      required(missing);
      if (missing) return null;
      if (!isObject(raw)) {
        problem('wrong-kind');
        return null;
      }
      const href = safeLink(raw.href);
      if (href === null) {
        problem('bad-link', `${path}.href`);
        return null;
      }
      return { label: typeof raw.label === 'string' ? raw.label : '', href };
    }
    case 'openingHours': {
      if (!missing && !isObject(raw)) problem('wrong-kind');
      const days = isObject(raw) ? raw : {};
      const week = Object.fromEntries(
        DAYS.map((day) => {
          const stored = days[day] ?? [];
          if (!Array.isArray(stored)) {
            problem('wrong-kind', `${path}.${day}`);
            return [day, []];
          }
          const times = stored.flatMap((time: unknown, i) => {
            const at = `${path}.${day}.${i}`;
            if (
              !isObject(time) ||
              typeof time.from !== 'string' ||
              typeof time.to !== 'string' ||
              !TIME.test(time.from) ||
              !TIME.test(time.to)
            ) {
              problem('bad-time', at);
              return [];
            }
            // A bar can close after midnight. Later than 6:00 is more likely a typing mistake.
            const nextDay = time.to < time.from && time.to <= '06:00';
            if (time.from >= time.to && !nextDay) problem('closes-before-opening', at);
            return [{ from: time.from, to: time.to }];
          });
          return [day, times];
        }),
      ) as OpeningHours;
      required(DAYS.every((day) => week[day].length === 0));
      return week;
    }
    case 'list': {
      if (!missing && !Array.isArray(raw)) problem('wrong-kind');
      const ids: UsedIds = new Map();
      const rows = (Array.isArray(raw) ? raw : []).flatMap((row: unknown, i) => {
        if (!isObject(row)) {
          problem('wrong-kind', `${path}.${i}`);
          return [];
        }
        const values = parseFields(definition.fields, row, `${path}.${i}`);
        addAll(problems, values.problems);
        return [{ id: uniqueId(row.id, i, ids), ...values.value }];
      });
      required(rows.length === 0);
      return rows;
    }
  }
}

/** Reads stored fields. The result always has every field, with a value of the right kind. */
export function parseFields<F extends Fields>(
  definitions: F,
  raw: unknown,
  path = 'fields',
): Parsed<ValuesOf<F>> {
  const problems: Problem[] = [];
  const stored = isObject(raw) ? raw : {};
  if (!isObject(raw)) problems.push({ path, code: 'wrong-kind' });
  const value = Object.fromEntries(
    Object.entries(definitions).map(([name, definition]) => [
      name,
      parseField(
        definition,
        Object.hasOwn(stored, name) ? stored[name] : undefined,
        `${path}.${name}`,
        problems,
      ),
    ]),
  );
  return { value: value as ValuesOf<F>, problems };
}
