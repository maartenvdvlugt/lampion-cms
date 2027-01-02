# Dependencies

Every package we use can break, stop or be hijacked, and its own packages can too. So we keep the list short, and write down why each one is on it. [AGENTS.md](../AGENTS.md#before-you-add-a-dependency-or-a-component) has the questions we ask first.

## What websites get

| Part | Packages |
| --- | --- |
| `packages/core` | None |
| `packages/website` | None. It reads Firebase with `fetch`, so visitors never download the Firebase package |
| `packages/visitors` | `firebase`, for the login. Never build login yourself. Visitors only download it on the account page, and on a page for members after they logged in |
| `packages/search` | None. Finding words in a few hundred pages is a small job. Not chosen: a search service such as Algolia (costs, an extra account, and it sees what visitors look for), Firestore's own text search (only in another edition of the database), and Pagefind (needs a website of finished files) |
| `packages/next` | None of its own. It uses the `next` and `react` that your website already has, and `packages/visitors` |

## What the admin uses

The admin is a separate app. Its packages never end up in the website.

| Package | Why | Instead of |
| --- | --- | --- |
| `firebase` | Login, and reading and writing content | Never build login yourself |
| `react`, `react-dom` | Keep a screen with many fields equal to the content. Needed by React Aria | Updating the page by hand, which is where mistakes hide |
| `react-aria-components` | Buttons, fields, checkboxes and explanations that work with a keyboard, touch and a screen reader. Dialogs and menus later. No look of its own | Building and testing that ourselves |
| `prosemirror-model`, `-state`, `-view`, `-commands`, `-keymap`, `-history`, `-schema-list` | Typing inside a text block: the cursor, phone keyboards, pasting, undo. Brings 4 small packages of its own. Only `packages/editor/src/prosemirror.ts` uses it | Building that ourselves: browsers and phone keyboards all behave differently there. Our own try failed at selecting over several paragraphs |
| `lucide-react` | Icons. Only the ones we use are included. Needs nothing but React | Drawing them |

The font, [Atkinson Hyperlegible Next](https://www.brailleinstitute.org/freefont/), is two files in `packages/admin/src/fonts`. So it isn't a package, and no font service sees who uses the admin.

Built ourselves: the screens, the forms, the toolbar and blocks of the text editor, how a text is stored, cleaning up pasted lists from Word, saving, comparing versions and the addresses of the screens.

## What the plug-ins use

Only for websites with a [plug-in](plug-ins.md). They run at Google, and never end up in the website or the admin.

| Package | Why | Instead of |
| --- | --- | --- |
| `firebase-functions` | Starts our code when something changes in the database, and gives it the key. Made by Google | There is no other way that Firebase supports. It is what makes the key unreadable for a browser |
| `firebase-admin` | Reads and writes the database from there. Made by Google. Together they bring about 210 packages, and that is the reason why they aren't installed with the website | Calling Google's API ourselves, which means building the login of the server |

Left out: the packages of Netlify, Vercel, Cloudflare and email services. Each needs one request with `fetch`.

## What we only use to build and test Lampion

These never end up in a website.

| Package | Why | Instead of |
| --- | --- | --- |
| `typescript` | Finds mistakes before they run, and tells developers which fields they have | – |
| `@types/node` | Lets TypeScript understand Node.js | – |
| `firebase-tools` | Firebase's own test database, the only way to test the rules without a real project. `npm run setup` also uses its login, and it puts in the rules. Brings by far the most packages | Building the login with Google ourselves |
| `@firebase/rules-unit-testing` | Firebase's own helper to act as different people | Making login tokens ourselves |
| `vite` | Turns the admin into files a browser understands, and starts the examples | – |
| `playwright` | Uses the admin in a real browser, on a computer and a phone size | Testing by hand before every change |
| `marked` | Turns the pages in `docs` into the docs website. MIT licence, brings nothing else, and `firebase-tools` already uses it | A complete docs package, such as Starlight or VitePress. Those bring 170 to 410 packages for a few pages |
| `axe-core` | Finds common accessibility problems on every screen | – |
| `next` | Only for the example in `examples/nextjs`, and to check `packages/next`. MIT licence, made by Vercel. Brings about 15 packages and a compiler for your computer. `sharp`, which makes photos smaller, is optional, and its `libvips` has the LGPL licence | – |
| `@types/react`, `@types/react-dom` | Let TypeScript understand React | – |

Built ourselves for the website: showing rich text, the sitemap, titles and the preview. They are small, and they are our own content model.

Built ourselves for the docs website: the menu, the look and the files for AI tools. Its search is the one from `packages/search`.

Left out: a test runner (Node.js has one), a router and a form package (small jobs here), and a package to check data such as Zod (the content model is ours to build, and it has to repair content, not only refuse it), and a list of every country's phone numbers and addresses such as `libphonenumber-js` (large, changes often, and a shop owner knows their own number; names of countries come from the browser).

## How we keep them safe

- Exact versions, so an update is always a visible change.
- `.npmrc` skips versions of less than 7 days old, and stops packages from running code during installation. A security fix in this repository doesn't wait, but then we first read what changed in the package.
- Dependabot proposes updates, and tests have to pass.
