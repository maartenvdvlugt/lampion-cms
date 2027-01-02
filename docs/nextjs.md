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
| Chosen items | `await lampion.related(item.fields.related, item.language)`. See [the content model](content-model.md#point-to-other-pages-and-items) |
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

The title of a fixed page is its name in the admin, such as "News page". Give visitors a better one with `titleOf` in `lampion.ts`, as in the example. The home page has the name of the website.

For search results, an editor can choose other words for any page, under **In Google**, **Title in Google**. The website then uses exactly those, also on social media. Fill it in for the home page at least: what you do, and where. That is `searchTitle` of the item, or an empty text.

## Search for visitors

The website makes one small file per language with the text of every public page. The browser loads it when a visitor starts to type, and finds the pages itself. So there is no search service, it costs nothing extra, and nobody sees what people look for. Pages for members are never in it.

Two files: `app/lampion/search/[language]/route.ts` makes the list, and `app/Search.tsx` shows the field and the results. Change how it looks, or make your own with `useSearch(query, language)` from `@lampion-cms/next/search`.

- All the words have to be on the page. Capitals and accents don't matter, and "winkel" also finds "fietsenwinkel". A spelling mistake finds nothing.
- It is made for up to a few hundred pages. Every visitor who searches downloads all the text, so a website with thousands of long articles needs a search service.
- Don't want it? Remove both files, and `<Search>` from the layout.

## More languages

Nothing extra. `/de/kontakt` shows the German page, and `lampion.language(params)` gives `lang` and `dir` for `<html>`. In your own parts, give the language along: `lampion.many('news', { language: item.language })`. For a menu to switch language, use `item.languages`. See [Languages and regions](languages.md).

## After publishing

Next.js remembers every page, so the website is fast and reads Firebase very little. After publishing, the admin tells the website which type of content changed. Next.js then makes a page again when someone visits it, and that one visitor still gets the old page. So the admin visits the item, your fixed pages, the sitemap and the search list itself, and a moment later everyone sees the change there. On other pages, such as another news post, the first visitor can still see the old one. Two things are needed: `refresh: true` in the [admin](../examples/bike-shop/admin/main.ts), and your website in `connect-src` of [its headers](hosting-the-admin.md#headers).

If that message gets lost, the website looks for new content by itself every hour. Change that with `refreshAfter`, in seconds.

The address for this has no password, on purpose: a password in the admin would be readable by anyone. It only accepts the admin, but someone can pretend to be it. All they reach is that the website reads its public content again.

Firebase's free plan has a maximum for each day. When it is used up, the pages that Next.js remembers stay online, and a change shows when Firebase answers again. An address that Next.js hasn't made a page for yet gives an error until then. So keep `generateStaticParams`: it makes every page beforehand.

## Pages for members

Visitors can sign up and log in, and then see pages that nobody else can. Firebase does the login itself. The [security rules](security-rules.md) decide what each visitor may read.

Add the address of the account page to your config. Then a type can be for members:

```ts
// lampion.config.ts
visitors: { account: '/account' },
types: {
  club: { label: 'Club', amount: 'one', path: '/club', audience: 'members', fields: {} },
},
```

`createLampion` now also needs the `apiKey` of your Firebase project. Then there are four files:

| File | What it does |
| --- | --- |
| `app/members.tsx` | Shows a page to one member |
| `app/[[...path]]/not-found.tsx` | Put `<lampion.MembersOnly show={showForMember}>` around what is there |
| `app/[[...path]]/page.tsx` | Shows `<lampion.Account params={params} />` when `await lampion.isAccount(params)` is true |
| `app/lampion/file/route.ts` | One line. For photos and files on these pages |

Copy them from [the example](../examples/nextjs/app), and read `app/members.tsx`:

```tsx
'use server';
export const showForMember: ShowForMember = async (token, path) => {
  const member = lampion.forMember(token);
  const item = await member.at(path);
  return item && { title: item.title, page: <Show item={item} member={member} /> };
};
```

`member.one` and `member.many` give what is only for members. `member.related` gives both, so a page for members can point to other pages for members. `lampion.one` and `lampion.many` never do, so a list for everyone can't show a title that is for members.

Put a link to `/account` in your header or footer. The form has no look of its own: everything is inside `.lampion-account`. To change its words, give `accountTexts: { en: { signUp: 'Join the club' } }` to `createLampion`. English and Dutch are there. For another language, give all of them.

In the Firebase console, under **Authentication**, **Settings**, **Authorized domains**, add the domain of your website. Then the link in Firebase's emails brings visitors back to it. Then an owner opens the admin, goes to **Settings** and chooses who can become a member. Until then, nobody can sign up.

### In the admin

- **Who gets in.** By default an owner approves everyone. New requests are under **People**, with a red number in the menu. There an owner also switches off someone's access. That works the next time a page loads, and a page that is already open stays readable until then.
- **Removing someone** from the list ends their access and the block on their address, so they can sign up again. Their login stays at Firebase. Delete that in the Firebase console, under **Authentication**.
- **One page or item for members.** Under **Who sees this?** an editor chooses **Only members**. It counts after publishing. A news post for members isn't in the list for everyone, so show it with `member.many`. Is the whole type for members? Use `audience: 'members'` in the config.
- **An old version can't open a page.** Putting back an old version of a page for members keeps it for members.

### What is remembered, and what isn't

Your website is made before anyone logs in, and every visitor gets the same HTML. So that HTML never has anything for members. It is the page for "not found", and it doesn't say whether there is a page at this address. After someone logs in, their browser asks for the page with their own login.

- **Next.js and your host never keep a page for members.** Each answer is for one visitor. Don't use `'use cache'`, `unstable_cache` or `force-cache` for anything that comes from `forMember`.
- **They aren't in** the sitemap, structured data, titles, descriptions or what social media show.
- **Each view reads Firebase**, while a public page is remembered. On the free plan, 50,000 reads a day are free.
- **Switching off someone's access works for the next page they open.** What is already on their screen stays there.
- **Did a public page become members-only?** After publishing, the page is gone within a few seconds. A list on another page, such as "more news" below a post, can show its title until someone visits that page. If the message to your website gets lost, it stays for up to `refreshAfter`: an hour. Search engines and other websites can keep their own copy for longer.

### Photos and files on these pages

`<Photo>`, `<RichText>` and `<FileLink file={...} />` also work for uploads that are only for members. The browser gets them through `/lampion/file` with the login of the visitor, and nothing keeps them. So they load a bit later than other photos. In the preview you see only their description.

`lampion.fileAddress` gives null for such a file, because there is no address that works on its own. These photos are **not** protected, whatever the page:

- files of your website itself, such as `/photos/shop.jpg`, and photos from another website
- an upload that was added while the page was for everyone. Upload it again after the page becomes members-only.

### Your own login on the website

Someone on the team can't log in on the website with the same login. Every script on your website, such as one for statistics, can use the login of who is logged in there. For a visitor that gives access to some pages, but for an owner it would give away the admin. Use another email address to look around as a visitor.

## Preview

The admin opens your website in a frame and hands over the draft. Nothing is stored, and visitors never see it. `<Preview>` in the layout takes care of it. Put it around the "not found" page too, as in the example, so that a new item can be previewed.

Content without a page of its own, such as reviews, is in the preview of the page that shows it. Name that page in [`shownOn`](content-model.md#types). `lampion.preview` gives `from`, which also has what isn't published yet:

```tsx
// app/preview.tsx
export async function show(given: Preview, path: string) {
  return lampion.preview(given, path, (item, from) => <Show item={item} from={from} />);
}
```

In `<Show>`, use `from.one`, `from.many` and `from.related` for other content, with `from = lampion` for visitors, as in the example. `lampion` itself never has drafts, so a page for visitors can't get one.

Your header and footer are around the preview, so they stay as they are online.

## What to know

- **It needs a host that runs Next.js.** With `output: 'export'` you get plain files: the pages work, but preview, refreshing after publishing and old addresses don't.
- **The admin is a separate app, on [its own address](hosting-the-admin.md).** Not a page of this website.
- **Old addresses use a temporary redirect.** Browsers remember a permanent one forever, and then an item that gets its old address back can't be opened.
- **"Not found" needs JavaScript to show its text.** That is how Next.js works. Visitors see it, and search engines only need the status 404, which is there.
- **The status of a page for members is 404**, also for a member who can read it. That is right for search engines. Does your host have its own page for a 404? Then switch that off.

## Another framework

`@lampion-cms/website` does the reading, and knows nothing about Next.js. It works wherever `fetch` runs on a server or during a build:

```ts
const website = createWebsite(config, { firebase: { projectId: 'my-shop' } });
const found = await website.at('/contact'); // { item }, { movedTo } or null
```

Support for another framework is a layer such as [`packages/next/src`](../packages/next/src), which is a few small files.
