# How Lampion is built

```
your website                     the admin
(Next.js or anything else)       (a separate app on its own address)
        \                           /
         \                         /
          packages/core: what content looks like
                     |
          Firebase: login, database, photos
          guarded by firebase/*.rules
```

Three choices explain most of it:

- **There is no server of our own.** The website and the admin talk to Firebase directly. That works on Firebase's free plan, and there is nothing for you to keep running. It also means the [security rules](security-rules.md) are the real protection.
- **The admin is a separate app.** It doesn't care how the website is made. On its own address, such as `admin.example.com`, scripts on the website can't reach its login. It refuses to open on the address of the website, or inside another website. See [Hosting the admin](hosting-the-admin.md).
- **The framework is a thin layer.** Everything about content is in `packages/core`, which knows nothing about Next.js, React or Firebase. Support for another framework only needs another thin layer.

## Where each part goes

| Folder | What | Status |
| --- | --- | --- |
| `packages/core` | The content model: config, fields, blocks, [languages and regions](languages.md), safe reading, rights | Here |
| `firebase` | Security rules and their tests | Here |
| `examples/bike-shop` | An example website: its config, content and admin | Here |
| `packages/editor` | Typing inside a text block, with ProseMirror. The toolbar and the other blocks are in `admin` | Here |
| `packages/admin` | The admin: screens, forms, publishing. Uses React Aria for menus, dialogs and the like | Started: log in, pages, edit, long texts, preview, check and publish, history, lists, media, messages, people, settings, translate, [accessibility tips](accessibility.md) |
| `packages/website` | Reading published content and sending [forms](forms.md), for any website. No framework, no Firebase package | Here |
| `packages/visitors` | Signing up and logging in on the website, with Firebase's own login. Runs in the browser, and any framework can use it | Here |
| `packages/next` | The thin layer for [Next.js](nextjs.md): pages, titles, sitemap, preview, new content right after publishing | Here |
| `starter` | What a new website starts with. `npm run new` copies it, and adds the packages and the rules | Here |
| `examples/nextjs` | The same example website, made with Next.js | Here |
| `packages/search` | Search for visitors. Collects the words of public pages, and finds them in the browser of the visitor. No search service | Here |
| `plugins/<name>` | Optional extras with a server function, such as an email for each message from a [form](forms.md). Each checks rights itself | Later |
| `examples/no-framework` | A plain HTML website, to prove that Lampion isn't tied to Next.js | Here |

## Who may use what

- `core` uses nothing. A test checks this.
- `editor`, `admin`, `website`, `visitors`, `search` and `next` use `core`, and never each other. The exceptions: `admin` uses `editor`, and `next` uses `website`, `visitors` and `search`.
- `website` uses only `core` and `fetch`. What is special to a framework goes in the layer for it.
- Only one file in `editor` touches ProseMirror. It reads and writes our own blocks, so ProseMirror can be replaced without changing anyone's content.
- Nothing uses a plugin. Lampion has to work fully without them.

## Preview

The admin opens your website in a frame. The website asks for the preview, and the admin hands over the draft, straight from one window to the other. So the website needs no login, and drafts stay closed to visitors. An old version is shown the same way.

```ts
const preview = await askForPreview('https://admin.example.com'); // null for visitors
const data = preview?.id === id ? preview.data : published;
const { item } = parseItem(config, id, data);
```

The address is the one of your admin. Messages from any other website are ignored. Your website must allow the admin to put it in a frame, so if it sends a `Content-Security-Policy` with `frame-ancestors`, add the admin there.

## From typing to the website

1. The editor types. After a short pause the admin saves a **draft**, which only the team can read. It saves only the parts that changed. When someone else changed the same part, the editor sees both versions and chooses.
2. They publish. The admin checks the draft with `parseItem`. Then it copies exactly what was checked to **published** and adds a **version** to the history, in one step.
3. The website reads **published** without logging in, so it can only ever get public content. It shows what `parseItem` gives back.
4. If the website remembers its pages, as one with Next.js does, the admin then tells it which type of content changed.

Pages for members are the exception. They load in the browser after login, and stay out of the HTML and the sitemap. The website reads them with the login of that one visitor, so the security rules decide. See [Pages for members](nextjs.md#pages-for-members).
