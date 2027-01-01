# Ready-made sets

Many websites have products, events or a blog. Lampion has those types ready, so you don't have to think of every field. They are only a start: nothing in Lampion needs them, and you can change every part.

```ts
import { defineConfig, sets } from '@lampion-cms/core';

export default defineConfig({
  site: { name: 'Kade Cycles', url: 'https://kadecycles.example', language: 'en', country: 'NL', currency: 'EUR', timeZone: 'Europe/Amsterdam' },
  types: {
    products: { ...sets.en.product, path: '/products/:slug' },
  },
});
```

`sets.en` has English labels and `sets.nl` has Dutch ones. Editors see these words, so change them to what your client says.

| Set | Fields | Order |
| --- | --- | --- |
| `blogPost` | `date`, `photo`, `text`, `author` | Newest first |
| `product` | `photo`, `price`, `availability`, `text`, `brand` | A to Z |
| `event` | `start`, `end`, `place`, `address`, `photo`, `text`, `price`, `tickets`, `status` | First one first |
| `teamMember` | `role`, `photo`, `text`, `email`, `phone` | By hand |
| `location` | `address`, `hours`, `phone`, `email`, `photo`, `map` | A to Z |
| `faq` | `answer`. The title is the question | By hand |

Every item also has a title and a description. Give a set a `path` when each item has its own page, and leave it out when you only show them in a list. `product` and `event` have a price, so they need `currency` in `site`.

## Change a set

A set is ordinary config. You copy it with `...` and write over what you want to be different.

```ts
// Leave out the brand, and add a size.
const { brand, ...product } = sets.en.product.fields;

bikes: {
  ...sets.en.product,
  label: 'Bikes',
  path: '/bikes/:slug',
  fields: {
    ...product,
    price: field.price({ label: 'Price', required: true }),
    size: field.number({ label: 'Frame size' }),
  },
},
```

A later version of Lampion can change a set. If you don't want that, copy its fields into your own config instead.

## Tell search engines what it is

Search engines and AI assistants understand a page better when it says "this is an event, it starts then, and it is there". That is called structured data. Lampion makes it from the fields:

```ts
import { structuredData } from '@lampion-cms/core';

const data = structuredData(config, item); // text, or null
```

Put the text in `<script type="application/ld+json">` on the page of that item. It can't close the script, whatever an editor types. In React this is the one place for `dangerouslySetInnerHTML`, because React would otherwise change the quotes:

```tsx
{data && <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: data }} />}
```

- It works because the sets have a `describes` setting, such as `describes: 'product'`. You can use that on your own types too. Lampion then uses the fields with the names in the table above.
- A field with another name isn't used. A field with the same name but another kind is a mistake, and `defineConfig` says so.
- On a contact page, use `describes: 'location'` with `amount: 'one'`. The name is then the name of the website.
- It doesn't work for items for members, because search engines can't read those.
- Photos in Firebase Storage need their full address: `structuredData(config, item, { addressOfUpload })`.
- There is none for questions, because [Google stopped showing those](https://www.seroundtable.com/google-drops-faq-rich-results-41298.html) in 2026.

Google decides itself whether it shows something extra. An event needs at least a start and an address, and a product needs a price. Check a page with the [Rich Results Test](https://search.google.com/test/rich-results).
