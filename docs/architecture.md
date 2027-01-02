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

- **No server is needed.** The website and the admin talk to Firebase directly. That works on Firebase's free plan, and there is nothing for you to keep running. Only the optional [plug-ins](plug-ins.md) run on a server, at Google. It also means the [security rules](security-rules.md) are the real protection.
- **The admin is a separate app.** It doesn't care how the website is made. On its own address, such as `admin.example.com`, scripts on the website can't reach its login. It refuses to open on the address of the website, or inside another website. See [Hosting the admin](hosting-the-admin.md).
- **The framework is a thin layer.** Everything about content is in `packages/core`, which knows nothing about Next.js, React or Firebase. Support for another framework only needs another thin layer.

## Where each part goes

| Folder | What | Status |
| --- | --- | --- |
| `packages/core` | The content model: config, fields, blocks, [languages and regions](languages.md), safe reading, rights | Here |
| `firebase` | Security rules and their tests | Here |
| `examples/bike-shop` | An example website: its config, content and admin | Here |
| `packages/editor` | Typing inside a text block, with ProseMirror. The toolbar and the other blocks are in `admin` | Here |
| `packages/admin` | The admin: screens, forms, publishing. Uses React Aria for menus, dialogs and the like | Started: log in, pages, edit, long texts, preview, check and publish, history, lists, media, messages, people, settings, translate, [accessibility tips](accessibility.md), help |
| `packages/website` | Reading published content and sending [forms](forms.md), for any website. No framework, no Firebase package | Here |
| `packages/visitors` | Signing up and logging in on the website, with Firebase's own login. Runs in the browser, and any framework can use it | Here |
| `packages/next` | The thin layer for [Next.js](nextjs.md): pages, titles, sitemap, preview, new content right after publishing | Here |
| `starter` | What a new website starts with. `npm run new` copies it, and adds the packages and the rules | Here |
| `examples/nextjs` | The same example website, made with Next.js | Here |
| `packages/search` | Search for visitors. Collects the words of public pages, and finds them in the browser of the visitor. No search service | Here |
| `packages/plugins` | Optional [plug-ins](plug-ins.md): server functions for Firebase that need a secret key. Now: building the website after publishing, an email for each message from a [form](forms.md), and login emails and invitations in your own words | Started |
| `examples/no-framework` | A plain HTML website, to prove that Lampion isn't tied to Next.js | Here |

## Who may use what

- `core` uses nothing. A test checks this.
- `editor`, `admin`, `website`, `visitors`, `search` and `next` use `core`, and never each other. The exceptions: `admin` uses `editor`, and `next` uses `website`, `visitors` and `search`.
- `website` uses only `core` and `fetch`. What is special to a framework goes in the layer for it.
- Only one file in `editor` touches ProseMirror. It reads and writes our own blocks, so ProseMirror can be replaced without changing anyone's content.
- `plugins` uses `core`, `firebase-admin` and `firebase-functions`. Nothing uses `plugins`, and Lampion has to work fully without them. The admin talks to a plug-in through the database.

## Preview

The admin opens your website in a frame. The website asks for the preview, and the admin hands over the draft, straight from one window to the other. So the website needs no login, and drafts stay closed to visitors. An old version is shown the same way.

```ts
const preview = await askForPreview('https://admin.example.com'); // null for visitors
const data = preview?.id === id ? preview.data : published;
const { item } = parseItem(config, id, data);
```

Content without a page of its own, such as reviews, comes along with the page that shows it: `withDrafts(config, 'reviews', published, togetherIn(config, preview), language)` gives the list as it will be. Nothing for members is in it.

The address is the one of your admin. Messages from any other website are ignored. Your website must allow the admin to put it in a frame, so if it sends a `Content-Security-Policy` with `frame-ancestors`, add the admin there.

## From typing to the website

1. The editor types. After a short pause the admin saves a **draft**, which only the team can read. It saves only the parts that changed. When someone else changed the same part, the editor sees both versions and chooses.
2. They publish. The admin checks the draft with `parseItem`. Then it copies exactly what was checked to **published** and adds a **version** to the history, in one step.
3. The website reads **published** without logging in, so it can only ever get public content. It shows what `parseItem` gives back.
4. If the website remembers its pages, as one with Next.js does, the admin then tells it which type of content changed.

Pages for members are the exception. They load in the browser after login, and stay out of the HTML and the sitemap. The website reads them with the login of that one visitor, so the security rules decide. See [Pages for members](nextjs.md#pages-for-members).

## A new version

Every change that people notice gets a line in `CHANGELOG.md`, under "Not released yet". Then, for a new version:

1. On a new branch, run `npm run release -- 1.2.0`. It writes the version everywhere, and puts those lines under it. Add `--security` when it solves a security problem: then owners of an older version see that, and can't put it away.
2. Make a pull request of it. **Merging it is the release.**
3. The rest goes by itself. After all tests on `main`, GitHub makes the tag and the [release](https://github.com/maartenvdvlugt/lampion-cms/releases). Then docs.lampion.dev gets the new `updates.json`, and [every admin reads it](updating.md#what-the-admin-asks-and-what-it-tells).

| From 1.0.0 to | When |
| --- | --- |
| 1.0.1 | It only repairs something |
| 1.1.0 | There is something new, and a website keeps working without changes |
| 2.0.0 | The developer of a website has to do something. `CHANGELOG.md` says what |

Developers get the newest release with `npm run newest`, and never what is on `main`. Owners only hear about a version that is released. Until the first release, developers get `main`.

`updates.json` holds two version numbers and no text. So someone who gets hold of it can show a false notice, and never their own words or link. For a security update, publish a security advisory on GitHub after the release, and never before.

## Plug-ins

```
the admin  →  a document in Firestore  →  the plug-in  →  the service
              (the rules check who)       (has the key)
                       ↑                       |
                       └── plugins/<name> ─────┘  "it worked", or why not
```

A new plug-in follows the same path:

1. Its choices go in `packages/core/src/plugins.ts`, without anything secret. `checkPlugins` refuses wrong ones.
2. Its function goes in `packages/plugins`, and starts from a change in the database. Never from an address on the internet, because then the function would have to check logins itself.
3. What sets it to work is checked by the rules. What the rules can't check, such as whether someone is still on the team, the function checks again.
4. The address of the service is fixed in the code, and the key comes from `defineSecret`.
5. It has a limit on how often it does something, and counts that in `usage`.
6. It writes down whether it worked with `report`, so that the admin can tell an owner.
7. `firebase/test-plugins` tests it with a made-up service, and [the threat model](threat-model.md) says what someone could try.
