# Languages and regions

A website with one language needs none of this. Set the language, and you're done:

```ts
site: { name: 'Kade Cycles', url: 'https://kadecycles.example', language: 'nl-NL' }
```

## More languages or countries

```ts
site: {
  name: 'Kade Cycles',
  url: 'https://kadecycles.example',
  language: 'nl-NL',               // the main language
  currency: 'EUR',                 // only needed for prices
  timeZone: 'Europe/Amsterdam',
  otherLanguages: {
    de: {},
    'nl-BE': {},                   // the same language in another country
    'en-GB': { currency: 'GBP', timeZone: 'Europe/London' },
    ar: {},                        // right to left works too
  },
},
```

Use a language (`de`), or a language with a country (`nl-BE`). When the main language has no country, you can add `country: 'NL'`. You can add a language later. Existing addresses and content stay as they are.

> [!IMPORTANT]
> Choose the main language once. Its text is stored as the original, and the other languages belong to it.

## One page in another language

A page that is only in another language than the website, such as a Dutch privacy page on an English website, needs no extra language. Put `lang` around its text in `app/Show.tsx`, so that a screen reader reads it with the right voice:

```tsx
<article lang="nl">…</article>
```

## What differs, and what doesn't

You decide for each field, with `localized`:

```ts
price: field.price({ label: 'Price', localized: true }),       // each country its own price
hours: field.openingHours({ label: 'Opening hours' }),          // the same everywhere
brand: field.text({ label: 'Brand', localized: false }),        // never translated
```

Without `localized`:

| Field | In other languages |
| --- | --- |
| Text, long text, rich text, link | Can be translated |
| Photo, file | The same, with a translated description |
| List | The same rows, and each field inside follows its own setting |
| Number, price, date, yes or no, one or several options, related items, opening hours, date with time, email address, phone number, address | The same everywhere |

So someone who changes the opening hours does it once, and can't forget a language.

## What visitors see

| Situation | On the website |
| --- | --- |
| The title isn't translated, or the translation isn't published | The page isn't there in that language |
| A text was added later and isn't translated yet | The page stays. That one text is in the main language |
| A country with the same language, such as `nl-BE` next to `nl-NL` | Everything from `nl-NL`, except what is filled in for Belgium |
| A country without its own price yet | The original price, in its own currency. Lampion never changes the currency of an amount |
| The item is hidden in a country | It isn't there |

## Translating in the admin

With more than one language, each page shows its languages at the top. A number says how many texts still need work. Choose a language to see the original with the translation below it.

- **Not translated**: visitors see the original, or no page at all when it is the title.
- **Original changed**: someone changed the original after it was translated. Change the translation, or say that it is still right.
- **Use the same as in English**: for a name or an address that is the same everywhere. It doesn't count any more. Is a field never translated? Then set `localized: false`, and nobody sees it here.
- **Leave this page out**: for a page that isn't meant for that language or country.

Before publishing, the editor chooses which languages go on the website. The others keep what they have now.

## Addresses

The main language has no prefix. The others start with their own: `/contact`, `/de/contact`, `/nl-be/contact`. You can translate the address too:

```ts
contact: { label: 'Contact', amount: 'one', path: '/contact', paths: { de: '/kontakt' }, fields: {} },
```

Each item in a list can have its own last part per language. Letters from every script work.

Don't send visitors to another language by yourself, based on their browser or country. Google [advises against it](https://developers.google.com/search/docs/specialty/international/managing-multi-regional-sites), because search engines may then miss pages. Show a menu with languages instead.

## On your website

```ts
const { language, path } = languageOfPath(config, location.pathname); // '/de/kontakt': 'de' and '/kontakt'
const { item } = parseItem(config, id, data, language);               // null when it isn't in this language
```

| You need | Use |
| --- | --- |
| `<html lang dir>` | `item.language` and `directionOf(item.language)` |
| A menu to switch language | `item.languages`, with the name from `formatsOf(config, language).languageName(language)` |
| `<link rel="alternate" hreflang>` | `alternatesOf(config, item)` |
| Dates, times, days, numbers and prices | `formatsOf(config, language)` |
| A list from A to Z | `inTitleOrder(items, language)` |
| `lang` on a text that isn't translated yet | `item.untranslated`, with places such as `fields.text` |

To find an item at an address, look for `slugKeys(config, language, slug)` in `slugs` with `array-contains-any`, and always only among the items of that `type`. Use the item where `path` is the address. If there is none, it is an old address: send the visitor to the `path` of the item you found.

## How it is stored

An item is one document for all languages. The main language is in the item itself. `translations` holds only what is different:

```ts
translations: {
  de: {
    slug: 'reifen-wechseln',                         // or null: the same as in the main language
    values: { title: 'Reifen wechseln', 'fields.prices.tyre.name': 'Reifen' },
    madeFrom: { title: '1k2j3h', … },                // to notice when the original changed
    files: [],
    hidden: false,
  },
}
```

A row in a list is found by its `id`, so a translation stays with its row when rows move.

- `toTranslate` lists everything that can be translated, and says what is missing or out of date.
- `withTranslation` changes one language, and gives the `translations` for `changedDraft`.
- `publication` publishes everything, or only some languages: `{ main: false, translations: ['de'] }`. What isn't named stays as it is on the website.

Anyone can read everything in a published item, also what no page shows. So a translation that visitors can't see isn't in there: one without a title, or of a language where the page is left out. `newDraft` and `changedDraft` keep it in `resting`, which only a draft has. `allTranslations(draft)` gives all of them together. Leaving a page out of a language always goes along with the next publication, also when someone only chose another language.

The history keeps all languages together: each version is exactly what was on the website. Putting an old version back therefore brings back its translations too. A language that was left out at the time keeps the text that is in the draft now.

One document can hold 1 MB, for all languages together. That is about a hundred long pages of text.

## The admin itself

The admin is in English and Dutch. Everyone chooses their own language, at the login or in the menu. It goes along to their other computers and phone. The languages of the website have nothing to do with this.

To add a language to the admin, copy `packages/admin/src/texts.nl.ts`, translate the texts and add it to `TEXTS` in `texts.ts`. TypeScript shows which texts are still missing.
