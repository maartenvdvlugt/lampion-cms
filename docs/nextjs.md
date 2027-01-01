# Lampion in a Next.js website

New website? [Set up a website with Lampion](set-up.md) makes all of this for you. [The example](../examples/nextjs) is a larger one, in two languages: start it with `npm run start:next`.

`@lampion-cms/next` is a thin layer. It reads what is published, fills in what search engines need, and shows new content right after publishing. How your website looks is up to you.

## The files

| File | What it does |
| --- | --- |
| `lampion.config.ts` | [Your content](content-model.md). The admin uses the same file |
| `lampion.ts` | Connects the website to your Firebase project |
| `next.config.ts` | Lets the admin show your website, for the preview |
| `app/[[...path]]/page.tsx` | Every page. Lampion finds the item at the address |
| `app/[[...path]]/layout.tsx` | Your header and footer, and the preview around the page |
| `app/preview.tsx` | Shows a page with changes that aren't published yet |
| `app/Show.tsx` | What each type of page looks like. This is your design |
| `app/sitemap.ts`, `app/robots.ts` | One line each |
| `app/Search.tsx`, `app/lampion/search/…` | [Search for visitors](#search-for-visitors) |
| `app/lampion/refresh/route.ts` | One line. The admin calls it after publishing |

Start with the connection:

```ts
// lampion.ts
import { createLampion } from '@lampion-cms/next';
import config from './lampion.config.ts';

export const admin = 'https://my-shop.web.app'; // the address of your admin
export const lampion = createLampion(config, { firebase: { projectId: 'my-shop' }, admin });
```

There is no password or key in it. The website reads Firebase like any visitor, so the [security rules](security-rules.md) keep everything back that isn't public. Never add a service account key to a website: it goes around every rule.

Then a page is this:

```tsx
// app/[[...path]]/page.tsx
export default async function Page({ params }: { params: Params }) {
  return <Show item={await lampion.find(params)} />;
}
export const generateMetadata = async ({ params }: { params: Params }) => lampion.metadata(await lampion.find(params));
export const generateStaticParams = () => lampion.staticParams();
```

`find` shows your "not found" page when nothing is at the address, and sends visitors from an old address to the new one.

## Show an item

Check `item.type` first. Then TypeScript knows the fields.

| You need | Use |
| --- | --- |
| A fixed page | `await lampion.one('contact')`. It is null when it isn't published |
| A list | `await lampion.many('news', { limit: 3 })`, in the order of the config |
| Rich text | `<RichText blocks={item.fields.text} />` |
| A photo | `<Photo image={item.fields.photo} />`. Add `first` to the one at the top of the page, so it loads first |
| A form | `<Form {...lampion.form('contact', item.language)} />`. See [Forms](forms.md) |
| An uploaded file | `lampion.fileAddress(file)` |
| Dates, times and prices | `lampion.formats(item.language)` |

Another look for one kind of block? Give `RichText` your own, and the rest stays as it is:

```tsx
<RichText blocks={item.fields.text} show={{ quote: ({ text, source }) => <MyQuote by={source}>{text}</MyQuote> }} />
```

## Easy to find

These are filled in for every page:

- the text itself, in the HTML. Search engines and AI assistants can read it without running scripts
- the title and description, and what social media show
- the one right address (`canonical`), and the addresses in other languages (`hreflang`)
- `sitemap.xml` and `robots.txt`
- structured data, such as opening hours, prices and events. Put `<StructuredData item={item} />` on the page

The title of a fixed page is its name in the admin, such as "News page". Give visitors a better one with `titleOf` in `lampion.ts`, as in the example.

## Search for visitors

The website makes one small file per language with the text of every public page. The browser loads it when a visitor starts to type, and finds the pages itself. So there is no search service, it costs nothing extra, and nobody sees what people look for. Pages for members are never in it.

Two files: `app/lampion/search/[language]/route.ts` makes the list, and `app/Search.tsx` shows the field and the results. Change how it looks, or make your own with `useSearch(query, language)` from `@lampion-cms/next/search`.

- All the words have to be on the page. Capitals and accents don't matter, and "winkel" also finds "fietsenwinkel". A spelling mistake finds nothing.
- It is made for up to a few hundred pages. Every visitor who searches downloads all the text, so a website with thousands of long articles needs a search service.
- Don't want it? Remove both files, and `<Search>` from the layout.

## More languages

Nothing extra. `/de/kontakt` shows the German page, and `lampion.language(params)` gives `lang` and `dir` for `<html>`. In your own parts, give the language along: `lampion.many('news', { language: item.language })`. For a menu to switch language, use `item.languages`. See [Languages and regions](languages.md).

## After publishing

Next.js remembers every page, so the website is fast and reads Firebase very little. After publishing, the admin tells the website which type of content changed. Next.js then makes a page again when someone visits it, and that one visitor still gets the old page. So the admin visits the item and your fixed pages itself, and a moment later everyone sees the change there. On other pages, such as another news post, the first visitor can still see the old one. Two things are needed: `refresh: true` in the [admin](../examples/bike-shop/admin/main.ts), and your website in `connect-src` of [its headers](hosting-the-admin.md#headers).

If that message gets lost, the website looks for new content by itself every hour. Change that with `refreshAfter`, in seconds.

The address for this has no password, on purpose: a password in the admin would be readable by anyone. It only accepts the admin, but someone can pretend to be it. All they reach is that the website reads its public content again.

Firebase's free plan has a maximum for each day. When it is used up, the pages that Next.js remembers stay online, and a change shows when Firebase answers again. An address that Next.js hasn't made a page for yet gives an error until then. So keep `generateStaticParams`: it makes every page beforehand.

## Preview

The admin opens your website in a frame and hands over the draft. Nothing is stored, and visitors never see it. `<Preview>` in the layout takes care of it. Put it around the "not found" page too, as in the example, so that a new item can be previewed.

## What to know

- **It needs a host that runs Next.js.** With `output: 'export'` you get plain files: the pages work, but preview, refreshing after publishing and old addresses don't.
- **The admin is a separate app, on [its own address](hosting-the-admin.md).** Not a page of this website.
- **Old addresses use a temporary redirect.** Browsers remember a permanent one forever, and then an item that gets its old address back can't be opened.
- **"Not found" needs JavaScript to show its text.** That is how Next.js works. Visitors see it, and search engines only need the status 404, which is there.
- **Pages for members aren't there yet.** They stay out of the website, the lists and the sitemap.

## Another framework

`@lampion-cms/website` does the reading, and knows nothing about Next.js. It works wherever `fetch` runs on a server or during a build:

```ts
const website = createWebsite(config, { firebase: { projectId: 'my-shop' } });
const found = await website.at('/contact'); // { item }, { movedTo } or null
```

Support for another framework is a layer such as [`packages/next/src`](../packages/next/src), which is a few small files.
