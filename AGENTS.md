# Instructions for AI coding tools

Lampion is an open-source CMS on Firebase. A beginner developer sets it up, and someone without technical knowledge uses the admin. Early development: the content model, the security rules and the first admin screens exist (log in, pages, edit, long texts, preview, check and publish, history, lists, media, messages, people, settings, translate, accessibility tips, help). Don't describe planned parts as if they work.

## Commands

```sh
npm install
npm run typecheck     # TypeScript, no output files
npm start             # example website and admin, with Firebase's test version
npm run start:next    # the same, with the website made with Next.js
npm run test:core     # content model and admin logic, under a second
npm run setup         # sets up Firebase for a website. Without --yes it only says what it would do
npm run update        # gives a website made with "npm run new" this version
npm run newest        # the newest release, for who uses Lampion. Work on Lampion from main
npm run release       # a new version. Merging it releases it, so only when asked
npm run test:setup    # that command, with the real Firebase command line and a made-up Google
npm run docs          # docs.lampion.dev on your own computer
npm run test:docs     # the docs website in a real browser, and every link in docs
npm run test:rules    # security rules in the Firebase emulator, needs Java 25
npm run test:plugins  # the plug-ins in the Firebase emulator, needs Java 25
npm run test:admin    # the admin in a real browser, needs Java 25 and Playwright's Chromium
npm run test:next     # the Next.js website in a real browser, needs the same
npm run test:starter  # makes a new website, installs it and publishes its first page
npm test              # all of the above
```

Tests use Node's own test runner on `.ts` files. Node can't run `.tsx`, so logic that needs a test goes in a `.ts` file. In this repository the packages run without a build step. `scripts/packages.ts` builds them for a new website. Import with the `.ts` extension, and use only TypeScript that disappears when types are removed (no `enum`, no `namespace`). Two files in one folder never differ only in capitals or in `.ts` and `.tsx`: a Mac and Windows see them as one.

## Where things are

| Path | What |
| --- | --- |
| `packages/core` | Content model. No dependencies, no framework, no Firebase |
| `packages/admin` | The admin. `content.ts`, `translating.ts`, `editing.ts` and `desk.ts` hold the logic, `store.ts` every write of content, `media-data.ts` uploaded files and settings, `messages-data.ts` what visitors sent, `team.ts` who is on the team, `visitors-data.ts` who is a member of the website, `updates-data.ts` whether there is a newer version, `tips.ts` the accessibility tips and `report.ts` those for the whole website, `texts.ts` every word on the screens (`texts.nl.ts` in Dutch), the `.tsx` files the screens |
| `packages/editor` | Typing inside a text block. Only `prosemirror.ts` touches ProseMirror. The toolbar and the other blocks are in `packages/admin/src/Blocks.tsx` |
| `packages/website` | Reading published content and sending forms with `fetch`, for any website. Only uses `core` |
| `packages/visitors` | Visitors who sign up and log in on the website, in their browser. Uses Firebase's login. Every word is in `texts.ts` |
| `packages/search` | Search for visitors, in their own browser. Only uses `core` |
| `packages/next` | The thin layer for Next.js. Checked through `examples/nextjs/tsconfig.json` |
| `packages/plugins` | Optional server functions. They go around the rules. `docs/architecture.md` says how to add one |
| `firebase/firestore.rules`, `firebase/storage.rules` | Who may read and write what |
| `firebase/test` | Tests for the rules, and for the admin's writes against those rules |
| `firebase/test-plugins` | Tests for the plug-ins, with a made-up service |
| `examples/bike-shop` | Example config, content and admin, also used by the tests |
| `starter` | What a new website starts with. `scripts/new-website.ts` copies it and adds the packages, made by `scripts/packages.ts` |
| `scripts/setup` | `npm run setup`. `google.ts` is the only file with the developer's Google login, `steps.ts` looks, plans and does |
| `examples/nextjs` | The same website in Next.js. Its tests are in `examples/test-next` |
| `examples/no-framework` | Example website in plain HTML |
| `docs` | Explanations for people. `docs/architecture.md` says where new parts go |
| `docs-site` | Makes docs.lampion.dev from `docs`. `pages.ts` is the menu |

## How content moves

`drafts` → publish → `published` plus a new document in `versions`, in one batch. Use `newDraft`, `changedDraft`, `restoredDraft` and `publication` from `packages/core` to make these documents, and never build them by hand.

In the admin, only `packages/admin/src/store.ts` writes content. Each save starts from the newest draft and changes only the parts the editor touched, so two people can work on one page.

## Rules that always hold

Before you build, read [the threat model](docs/threat-model.md) and ask: which border does this touch, what could someone try with it, and which test proves that it is stopped? Answer these in the pull request, and update the page in the same change. To look for mistakes in what exists, follow [the security review](docs/security-review.md).

1. **The security rules are the only real protection.** Lampion works without a server. Hiding a button in the admin protects nothing.
2. **Every change to a rules file needs a test that fails without it.** Test what must be refused, not only what must work. Never loosen a rule to make a feature or test pass.
3. **The rules and the code describe the same data.** Change these together:
   - the wrapper around items: `packages/core/src/items.ts` and `validContent` in `firestore.rules`
   - languages: `packages/core/src/languages.ts` and `language()` in `firestore.rules`
   - roles and rights: `packages/core/src/rights.ts`, `rightsOf` in both rules files
   - everything that is stored: the rules, the tables in `firebase/test/access.test.ts` and `docs/threat-model.md`, and `COLLECTIONS` in `items.ts`
   - messages from visitors: `packages/core/src/forms.ts` and `/messages` in `firestore.rules`
   - the words of emails: `EMAIL_LENGTHS` in `packages/core/src/emails.ts` and `/templates` in `firestore.rules`
   - the version: only with `npm run release`, which also writes `updates.json` for every admin
   - paths and kinds of files: `packages/core/src/media.ts`, `storage.rules` and `/media` in `firestore.rules`
4. **Never trust stored fields.** The rules don't check what is inside `fields`. Read items with `parseItem`, and never use raw Firestore data on a page.
   A message from a form comes from a stranger. Read it with `readMessage`, show it as text, and make no links from it except with `email` of `readMessage` and `phoneLink`.
5. **Never store or render HTML from an editor.** Rich text is a list of blocks. Don't use `dangerouslySetInnerHTML` or `innerHTML` for content. The one exception is the text of `structuredData`, inside its own script.
6. **Links go through `safeLink`, photo addresses through `safeImageAddress`.** Don't write a second check.
7. **What is for members never goes where others can get it**: not in HTML, a cache, the sitemap, structured data, search or the preview. The website reads it only with `forMember`, and never keeps the answer.
8. **Storage rules can do two database lookups per check.** A custom role already uses both. So what else has to be checked before storing a file goes in `asksWell` under `/team` in `firestore.rules`.
9. **Never describe an open security problem in this repository.** It is public. Tell the person you work for, or see `SECURITY.md`.
10. **Secrets never go in this repository, the database or the browser.** The Firebase web config isn't a secret. A service account key is, and so is the key of a plug-in: that only goes in Google's Secret Manager.
11. **A plug-in goes around the rules.** It only starts from a change in the database, never from an address on the internet. It checks itself what the rules can't, sends only to a fixed address, has a limit, and logs no key, address or content.

## Languages

One item is one document for all languages. `packages/core/src/translations.ts` decides what differs per language, and `docs/languages.md` explains it. A new kind of field needs a choice there, in `differs` and `FACTS`. Dates, numbers and prices go through `formatsOf`, never through a fixed language.

## The docs

The files in `docs` are also the website docs.lampion.dev. So a change in how something works changes its page in the same pull request.

- A new page needs a line in `docs-site/pages.ts`. Don't rename a page: its name is its address.
- Put a warning where the reader needs it. Something to check for every website also goes in `docs/before-you-go-live.md`.
- Write plain Markdown, without HTML or pictures. Use `> [!WARNING]` and the like for what really matters, and sparingly.
- Link to other pages and headings the way GitHub does. `npm run test:docs` fails on a link that goes nowhere.

## Before you add a dependency or a component

Ask in this order, and write the answer in `docs/dependencies.md` and the pull request:

1. Can we leave it out?
2. Does the platform already do it (browser, Node.js, React, Firebase)?
3. Is it login, encryption or HTML sanitizing? Then use a well-tested option and don't build it.
4. Is it an admin screen, a form or part of the content model? Then build it.
5. Otherwise: is building it a small job we can test well? Compare that with what the package brings along: number of packages, licence, who maintains it, known security problems.

`packages/core` has no dependencies. A test checks this.

## Words

Write for a beginner developer, and in the admin for a shop owner. Short sentences, no jargon.

| In the admin, write | Not |
| --- | --- |
| Pages, Media | Collections, Assets |
| On your website | Live, Deployed |
| Changes not published | Draft |
| Publish | Push, Sync, Submit |
| Put the old version back | Revert, Roll back |
| What is in the photo? | Alt text |

Every text of the admin goes in `packages/admin/src/texts.ts`, also labels for screen readers. Add the Dutch one to `texts.nl.ts`, informal ("je"). Dates, times, numbers and plurals go through the functions there, so they follow the language. In CSS, use `margin-inline-start` instead of `margin-left`, so a language that reads from right to left works too.

A button says what happens. An error says what is wrong and how to fix it. Lampion aims for WCAG 2.2 level AA, in the admin and in the HTML it makes.

## Pull requests

Does someone who uses Lampion notice the change? Then add a line to `CHANGELOG.md`, under "Not released yet".

Keep them small. Explain in plain language what changes for the people who use Lampion, and point out what deserves a careful look.
