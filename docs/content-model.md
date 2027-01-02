# The content model

You describe the content in `lampion.config.ts`. The [example](../examples/bike-shop/lampion.config.ts) shows a complete one.

## Types

A type is one page, or a kind of item you have many of.

| Setting | What it does |
| --- | --- |
| `label` | What the editor sees. Use your client's words |
| `about` | What you can change there, in a few words |
| `amount` | `'one'` for a fixed page such as Contact, `'many'` for a list such as news |
| `path` | The address: `/contact`, or `/news/:slug` for many. Leave it out for content without its own page, such as reviews |
| `paths` | The address in other languages. See [Languages and regions](languages.md) |
| `shownOn` | For a list without a path, such as reviews: the name of the page that shows them. **Preview** opens that page. Without it: the home page |
| `section` | The part of the website it belongs to. Without it: "pages" for a fixed page, and its own name for a list |
| `audience` | `'public'` (the default) or `'members'`, for visitors who are logged in. Needs `visitors: { account: '/account' }` in the config. See [Pages for members](nextjs.md#pages-for-members) |
| `order` | The order of a list on the website. See [Lists](#lists) |
| `itemLabel` | What one item of a list is called, such as "post". The admin makes "New post" of it |
| `titleLabel` | What the title of an item is called, such as "Name". Without it: "Title" |
| `describes` | What the items are, for search engines: `'product'`, `'event'` and so on. See [Ready-made sets](ready-made-sets.md#tell-search-engines-what-it-is) |
| `fields` | What can be filled in |

> [!IMPORTANT]
> Choose the name, `amount` and `section` of a type once. They are stored with the content, so after a change the website no longer shows what was made before. You can change labels, paths and fields at any time.

For a blog, products, events, a team, locations and questions, you can start from a [ready-made set](ready-made-sets.md).

## Lists

A blog, products or reviews: many items with the same fields. In the config this is a type with `amount: 'many'`. An item belongs to its type and not to a page.

```ts
blogPage: { label: 'Blog page', amount: 'one', path: '/blog', fields: { heading } },
blog: { label: 'Blog', amount: 'many', path: '/blog/:slug', order: { field: 'date', first: 'highest' }, fields: { date, text } },
```

- **The list and the items are separate.** `/blog` is a page with its own heading, and your website shows the items on it. The admin can see from the addresses that they belong together. You can show the same items on other pages too, such as the last three on the home page.
- **Every item is published by itself.** It has its own draft and history. An editor can take it off the website without deleting it.
- **Editors add items, developers add types.**

| `order` | What it does |
| --- | --- |
| `'title'` | From A to Z. The default |
| `{ field: 'date', first: 'highest' }` | By a date, number or text field. This puts the newest first |
| `'by hand'` | The editor decides |

An order by hand is stored apart from the items, in `orders`. Moving an item therefore never publishes its unfinished changes. The new order is on the website as soon as the editor chooses **Publish order**. New items come last, by title. Without an order yet, all of them are by title. Your website needs the whole list to put it in order, with `inOrder`, so use this for at most a few hundred items.

## Fields

Every field has a `label`, and can have a `hint`, `required` and `localized`. The last one is for [websites in more languages](languages.md). A page can't be published while a required field is empty.

| Field | For | Your website gets |
| --- | --- | --- |
| `field.text` | One line. Option: `maxLength` | `string` |
| `field.longText` | Plain text with several lines. Option: `maxLength` | `string` |
| `field.richText` | Text with headings, lists, links, photos, quotes and buttons | `Block[]` |
| `field.image` | A photo with its description. Option: `shape: '16:9'` | `Image` or `null` |
| `field.file` | A file to download, such as a menu as PDF | `Download` or `null` |
| `field.number` | A number. Options: `min`, `max` | `number` or `null` |
| `field.price` | An amount. Options: `min`, `max`. Needs `currency` in `site` | `{ amount: 12.5, currency: 'EUR' }` or `null` |
| `field.yesNo` | A switch | `boolean` |
| `field.date` | A day | `'2027-01-31'` or `null` |
| `field.dateTime` | A day with a time, such as the start of an event | `'2027-05-01T19:30'` or `null` |
| `field.email` | An email address | `string` |
| `field.phone` | A phone number, the way the editor wrote it | `string` |
| `field.address` | A postal address | `{ street, postalCode, city, region, country }` or `null` |
| `field.choice` | One of a few `options` | The name of the option, or `null` |
| `field.choices` | Any number of the `options`, such as the services of a project | A list of names of options, in the order of the config |
| `field.related` | Points to other pages or items, such as related news or the author. Needs `to`. Option: `max` | A list of `{ type, id }`. See [below](#point-to-other-pages-and-items) |
| `field.link` | A link with its text | `{ label, href }` or `null` |
| `field.openingHours` | Times per day, with breaks. Closing can be up to 6:00 the next day, so `to` can be earlier than `from` | `{ monday: [{ from, to }], … }` |
| `field.list` | Rows, such as a price list. Has its own `fields` | A list of rows, each with an `id` |

An empty field is never `undefined`. You get `''`, `[]`, `false` or `null`.

### Point to other pages and items

```ts
related: field.related({ label: 'Read more', to: ['news', 'repairs'], max: 3 }),
author: field.related({ label: 'Written by', to: ['team'], max: 1 }),
```

The editor chooses from the titles of these types, and sees which ones aren't on the website. Only the place is stored, and never a title or address. So ask for the items themselves, with Next.js or [`@lampion-cms/website`](nextjs.md#another-framework):

```ts
const items = await lampion.related(item.fields.related, item.language);
```

A changed title or address is right everywhere at once. What isn't published, was deleted, isn't in this language or is only for members is left out. **So the answer can be empty**, also when the field is `required`. Each item is one question to the database, and there are at most 50.

### Show an address, a phone number or a time

```ts
const formats = formatsOf(config, item.language);

formats.address(address);      // ['Molenkade 12', '3421 AA Oudewater'], one line each
formats.dateTime(start);       // '1 May 2027 at 19:30'
phoneLink(phone);              // 'tel:+31205550142', for the link
momentOf(start, 'Europe/Amsterdam') > new Date();   // is it still to come?
```

- **An address** is written in the order of its own country. An empty `country` means the country of the website, and visitors from elsewhere see its name below the address. Lampion knows the order for the countries where it differs most, such as the United States and the United Kingdom. Everywhere else the postal code comes before the city.
- **A date with a time** is the time on the clock at the place itself. It stays the same when summer time starts. Set `timeZone` in `site`, so Lampion knows which moment it is.
- **A phone number** isn't changed or checked against the rules of a country, because that needs a large list that changes often. A number without `+` and the country code only works inside that country.

## Forms

What visitors can send you, such as a contact form, is in `forms` of the same config. It uses some of these fields. See [Forms](forms.md).

## Reading content

```ts
import { parseItem } from '@lampion-cms/core';
import config from './lampion.config.ts';

const { item } = parseItem(config, id, data); // `data` is what Firestore gave you
if (item?.type === 'contact') {
  item.fields.phone; // TypeScript knows this is a string
}
```

**Always read content this way.** Firebase checks who saves something, but not what is inside the fields. `parseItem` gives you values of the right kind, removes unsafe links, and gives `null` when an item can't be used. One broken field never breaks the whole page.

In the admin, the same function gives a list of `problems` to solve before publishing.

Text from a `string` field is plain text. React shows it safely. Without a framework, use `textContent` and never `innerHTML`.

## Rich text

Rich text is a list of blocks, in our own format. It isn't HTML, and it isn't tied to the editor.

```ts
[
  {
    id: 'a1',
    type: 'text',
    parts: [
      { type: 'heading', level: 2, text: [{ text: 'Sunday ride' }] },
      { type: 'paragraph', text: [{ text: 'Meet at ' }, { text: 'the shop', link: '/contact' }] },
      { type: 'list', style: 'bullet', items: [{ text: [{ text: 'Bring a pump', bold: true }] }] },
    ],
  },
  { id: 'b2', type: 'image', image: { /* see below */ }, caption: 'Last year' },
  { id: 'c3', type: 'quote', text: 'Best ride of the year', source: 'Ann' },
  { id: 'd4', type: 'button', label: 'Call us', link: 'tel:5550142' },
]
```

Headings start at level 2, because level 1 is the title of the page.

An image block can have `image: null`, and a button `link: null`. Someone added it and didn't finish it. It can't be published like that, but your website should leave it out to be sure. `examples/no-framework/website.ts` shows how to turn blocks into a page.

## Photos and files

A photo or file is either in Firebase Storage, or an address:

```ts
{ source: 'upload', path: 'media/public/k3J…x9.jpg', alt: 'A red bike', decorative: false, width: 1600, height: 900 }
{ source: 'address', address: '/photos/shop.jpg', alt: 'Our shop', decorative: false, width: null, height: null }
```

A file to download has a `label` instead of `alt`. Uploads can be photos and PDF files. Video isn't possible yet, because of what the traffic could cost.

Uploads need Firebase's pay-as-you-go plan. Addresses work on the free plan: a file of the website itself, or an `https` address.

Editors can choose from the photos that you name in your config. That also works on the free plan:

```ts
export default defineConfig({
  photos: [{ address: '/photos/shop.jpg', alt: 'The front of our shop', width: 1600, height: 900 }],
  // site, types
});
```

`width` and `height` are the size of the file in pixels. They aren't required, but with both the page doesn't jump while the photo loads.

The address of an uploaded photo is `uploadAddress(storageBucket, image.path)`. That works for public photos only.

## How it is stored

Every item has the same small wrapper around your fields:

| Name | What |
| --- | --- |
| `schema` | The version of this wrapper |
| `type`, `section`, `audience` | From your config. The security rules use the first and the last |
| `slug` | The last part of the address, or `null` |
| `title` | For lists, and what search engines and social media show |
| `searchTitle` | Another title for search engines and social media, or an empty text |
| `description` | For search engines and social media |
| `fields` | Your fields |
| `sort` | What a list is sorted by, copied from the field in `order`. Every website can then use the same database indexes |
| `translations` | What is different in [other languages](languages.md#how-it-is-stored). `{}` with one language |
| `files` | The uploaded files it uses. The admin can then warn before someone deletes a file that is still needed |
| `revision` | Goes up by one with every save, so nobody overwrites someone else's work unseen |

`newDraft`, `changedDraft`, `restoredDraft` and `publication` in `packages/core` make these for you. An item can be in three places:

| Collection | What | Also stores | Who can read it |
| --- | --- | --- | --- |
| `drafts` | What editors work on | Who made and changed it, when it went in the bin, and `resting`: [translations that visitors can't see](languages.md#how-it-is-stored) | The team |
| `published` | What is on the website | Publishing dates, and `slugs`: every slug it has or had, so old links keep working | Its audience |
| `versions` | The history: everything that was ever on the website | Which item it belongs to, and who published it when | The team |
| `purged` | What was deleted for good: only its id, so that is never used again | Who deleted it, and when | The team |
| `media` | The uploaded photos and files: name, description, size | Who uploaded it, and when | The team |

A page keeps its own description of a photo, so changing it in Media doesn't change your pages.

Drafts and published copies have the same id. A fixed page uses the name of its type as its id. Published content never says who wrote it.

### The history

Every publish adds a complete copy to `versions`. Nobody can change a version. To put an old one back, its content becomes the draft, which is then published as a new version. So the history only grows, until an owner deletes the whole item for good.

All versions are kept. That costs one extra write for each publish, and reading only when someone opens the history. A version is about as big as the text of the page, often around 10 KB, and Firebase's free plan stores 1 GB. Photos aren't copied.

### Limits to know

When an owner deletes an item for good, the item goes first and then its history. If that stops halfway, the admin finishes it the next time an owner opens the list. One version can't be deleted on its own, so for personal data in an old version, delete the whole item and make it again.

Two items in a list can't get the same slug through the admin, also not when two people publish at the same moment. The rules can't check it, so a program of your own has to do that itself.
