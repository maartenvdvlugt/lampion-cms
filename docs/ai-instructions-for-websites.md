# Instructions for AI tools in your website

AI coding tools work better when they know how Lampion works. A [new website](set-up.md) gets the text below in `AGENTS.md`. For an older one, copy it there yourself. For Claude Code, also make a `CLAUDE.md` with one line: `@AGENTS.md`.

Looking for prompts to copy? See [Build with an AI assistant](ai-assistants.md).

---

```md
## Content: Lampion CMS

The content of this website comes from Lampion, a CMS on Firebase. Editors without technical knowledge change it in the admin.

Not sure how something works? Read https://docs.lampion.dev/llms.txt, a list of all pages as plain text. Don't guess.

### Describe content in `lampion.config.ts`

- `defineConfig({ site, types })`. A type has `label`, `amount` ('one' or 'many'), `path`, `fields`, and optionally `about`, `section`, `audience` ('public' or 'members') and `order`. Content without a page of its own, such as reviews, has no `path`. Name the page that shows it in `shownOn`, for the preview.
- `photos` in the config lists photos of the website that editors can choose: `{ address: '/photos/shop.jpg', alt: 'Our shop' }`. Always write the `alt`.
- Did this website replace an older one? Redirect its old addresses in `next.config.ts`: `withLampion({ admin }, { async redirects() { return [{ source: '/about-us.html', destination: '/about', permanent: true }]; } })`.
- `path` is '/contact' for one page, and must end in '/:slug' for many.
- A blog needs two types: one for the page with the list ('/blog'), and one for the items ('/blog/:slug').
- `order` is for many: 'title', 'by hand', or { field: 'date', first: 'highest' } for the newest first.
- Fields: `field.text`, `longText`, `richText`, `image`, `file`, `number`, `price`, `yesNo`, `date`, `dateTime`, `email`, `phone`, `address`, `choice`, `choices` (several options), `related` (points to other items), `link`, `openingHours`, `list`. There are no others. Don't invent options.
- Related posts, an author or the category of a project: `field.related({ label, to: ['news'], max: 3 })`, and never a text field with an address. It holds only `{ type, id }`. Read the items with `await from.related(item.fields.related, item.language)`, and show nothing when that is empty: it leaves out what visitors may not see.
- For a blog, products, events, a team, locations or questions, start from a set: `{ ...sets.en.product, path: '/products/:slug' }`. Also `blogPost`, `event`, `teamMember`, `location` and `faq`, and `sets.nl` for Dutch labels. Change labels to the words of the business, and leave out fields that nobody will fill in.
- Labels are for the editor. Use the words of the business, such as "Price list", and never technical words such as "slug", "array" or "hero".
- Don't rename a type, or change its `amount` or `section`, once there is content. Existing content would disappear from the website.

### Languages and regions

- One language: set `site.language`, such as 'nl-NL'. Nothing else is needed.
- More: add `site.otherLanguages`, such as { de: {}, 'en-GB': { currency: 'GBP' } }. Translated addresses go in `paths`.
- `localized: true` or `false` on a field decides whether it can differ per language. Texts can by default, and facts such as prices and opening hours can't.
- Don't make separate types or fields per language, such as `titleDe`.
- Read with `parseItem(config, id, data, language)`. It gives null when the item isn't in that language. Then show "not found", and not the main language.
- Get the language from `languageOfPath`, `<html dir>` from `directionOf`, hreflang links from `alternatesOf`, and dates, times and prices from `formatsOf`. Don't write formats yourself.
- Never redirect by browser language or country. Show a menu with `item.languages`.
- Use logical CSS, such as `margin-inline-start`, so right-to-left languages work.

### Forms

- A form is described in `forms` of `lampion.config.ts`, with `label`, `fields`, `button`, `sent` and `failed`. Fields can only be `text`, `longText`, `email`, `phone`, `number`, `yesNo`, `date`, `dateTime`, `choice` and `choices`.
- With more languages, `translations` needs every text in every language.
- `failed` gives another way to get in touch, such as a phone number.
- With Next.js: `<Form {...lampion.form('contact', item.language)} />` from `@lampion-cms/next/form`. Without it: `groupsOf`, `formIn` and `sendMessage`. Don't write to `messages` yourself, and don't make a route or server action for it.
- Ask for as little personal data as possible.

### With Next.js

- Everything goes through `lampion` from `lampion.ts`, made with `createLampion` from `@lampion-cms/next`. Don't read Firestore yourself, and don't add the `firebase` package to the website yourself.
- `lampion.find(params)` in `app/[[...path]]/page.tsx` gives the item at the address. A new type of page needs no new route: give the type a `path`, and show it where the other types are shown.
- `lampion.one('contact')` can be null. `lampion.many('news', { language, limit })` is already sorted. Inside `<Show>`, read other content with its `from` instead of `lampion`, so a preview has the drafts too.
- Show rich text with `<RichText blocks>`, photos with `<Photo image>`, and add `<StructuredData item>` to each page.
- Don't write a title, description, sitemap, canonical or hreflang yourself. `lampion.metadata(item)` and `lampion.sitemap()` do it. Better titles for fixed pages go in `titleOf` in `lampion.ts`. An editor can fill in `searchTitle`, and that comes first.
- Search for visitors is `useSearch` from `@lampion-cms/next/search`. Don't add a search service or package.
- Keep `<Preview>` around the page in the layout, and keep `app/lampion/refresh/route.ts`. Without them, Preview and publishing stop working well in the admin.
- Pages for members: set `visitors: { account: '/account' }` in the config and `audience: 'members'` on the type, and follow "Pages for members" in docs/nextjs.md of Lampion. Read them only with `lampion.forMember(token)` in `app/members.tsx`. Never cache what comes from it, and never read it in a layout, a page, `generateMetadata` or a route that is the same for everyone.
- Don't build your own login form, and don't check in the browser who may see something. The security rules decide.
- Don't add a secret to `refresh`, and don't use `output: 'export'`.

### Without Next.js

- Always use `parseItem(config, id, data)`, and show nothing when `item` is null. Never put raw Firestore data on a page.
- For previews in the admin: `const preview = await askForPreview(adminAddress)` in the browser. When `preview?.id === id`, give `preview.data` to `parseItem` instead of the published document. It is null for visitors. Never skip the address or accept such messages yourself.
- Check `item.type` first. Then TypeScript knows the fields.
- Empty fields are '', [], false or null. Handle each of them, for example by leaving out the heading above an empty list.
- Opening hours can go past midnight. When `to` is earlier than `from`, it closes the next day.
- Sort lists on the `sort` field of the stored document. For an order by hand, use `inOrder(config, type, items, order)` with the document `orders/<type>`.
- Rich text is a list of blocks, not HTML. Never use `dangerouslySetInnerHTML` or `innerHTML` for content.
- Write addresses with `formatsOf(config, item.language).address(address)`, one line each, and dates with time with `.dateTime(value)`. Use `phoneLink(phone)` for the link of a phone number.
- `dateTime` values have no time zone. To compare one with now, use `momentOf(value, config.site.timeZone)`, and never `new Date(value)`.
- For search engines, put `structuredData(config, item)` in `<script type="application/ld+json">`. This text is made safe for a script, so here `dangerouslySetInnerHTML` is allowed. Don't write structured data yourself.
- Without `@lampion-cms/next`, the address of a photo or file is `image.address` when `image.source` is 'address', and otherwise `uploadAddress(storageBucket, image.path)`. Give it also as `addressOfUpload` to `structuredData`.
- Use `alt=""` when `image.decorative` is true, and otherwise `image.alt`.
- The title of the page is the only `<h1>`. Headings in rich text start at level 2.
- Public content belongs in the HTML, so that search engines and AI assistants can read it. Content for members loads in the browser after login, and never goes in the HTML or the sitemap.

### Never do this

- Don't change or loosen the Firebase security rules to make something work. "Missing or insufficient permissions" means that the code asks for something it may not have. Without a login, always filter on `where('audience', '==', 'public')`.
- Don't use the Firebase Admin SDK or a service account key in the website. They go around every security rule.
- Don't write to the database from the website.
```
