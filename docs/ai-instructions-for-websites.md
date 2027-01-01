# Instructions for AI tools in your website

AI coding tools work better when they know how Lampion works. Copy the text below into `AGENTS.md` in the folder of your website. For Claude Code, also make a `CLAUDE.md` with one line: `@AGENTS.md`.

> [!NOTE]
> Lampion can't be installed yet. These instructions cover what exists today: the config and reading content. They grow with each step.

---

```md
## Content: Lampion CMS

The content of this website comes from Lampion, a CMS on Firebase. Editors without technical knowledge change it in the admin.

### Describe content in `lampion.config.ts`

- `defineConfig({ site, types })`. A type has `label`, `amount` ('one' or 'many'), `path`, `fields`, and optionally `about`, `section`, `audience` ('public' or 'members') and `order`.
- `path` is '/contact' for one page, and must end in '/:slug' for many.
- A blog needs two types: one for the page with the list ('/blog'), and one for the items ('/blog/:slug').
- `order` is for many: 'title', 'by hand', or { field: 'date', first: 'highest' } for the newest first.
- Fields: `field.text`, `longText`, `richText`, `image`, `file`, `number`, `price`, `yesNo`, `date`, `choice`, `link`, `openingHours`, `list`. There are no others. Don't invent options.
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

### Show content

- Always use `parseItem(config, id, data)`, and show nothing when `item` is null. Never put raw Firestore data on a page.
- For previews in the admin: `const preview = await askForPreview(adminAddress)` in the browser. When `preview?.id === id`, give `preview.data` to `parseItem` instead of the published document. It is null for visitors. Never skip the address or accept such messages yourself.
- Check `item.type` first. Then TypeScript knows the fields.
- Empty fields are '', [], false or null. Handle each of them, for example by leaving out the heading above an empty list.
- Opening hours can go past midnight. When `to` is earlier than `from`, it closes the next day.
- Sort lists on the `sort` field of the stored document. For an order by hand, use `inOrder(config, type, items, order)` with the document `orders/<type>`.
- Rich text is a list of blocks, not HTML. Never use `dangerouslySetInnerHTML` or `innerHTML`.
- Use `alt=""` when `image.decorative` is true, and otherwise `image.alt`.
- The title of the page is the only `<h1>`. Headings in rich text start at level 2.
- Public content belongs in the HTML, so that search engines and AI assistants can read it. Content for members loads in the browser after login, and never goes in the HTML or the sitemap.

### Never do this

- Don't change or loosen the Firebase security rules to make something work. "Missing or insufficient permissions" means that the code asks for something it may not have. Without a login, always filter on `where('audience', '==', 'public')`.
- Don't use the Firebase Admin SDK or a service account key in the website. They go around every security rule.
- Don't write to the database from the website.
```
