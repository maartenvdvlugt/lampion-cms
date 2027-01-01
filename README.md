<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/lampion-logo-on-dark.svg">
  <img src="docs/images/lampion-logo.svg" alt="Lampion" width="260">
</picture>

**The CMS you can hand over.**

You build a website for someone. With Lampion, they can change the text, photos and prices themselves, without calling you and without seeing a database. It runs on your own Firebase project.

**[Read the docs](https://docs.lampion.dev)**

> [!WARNING]
> Lampion is in early development. Don't use it for a real client yet. You can [try it on your own computer](#try-it), or [set up a website](docs/set-up.md) with your own Firebase project.

## How it works

You describe the content of the website in one file, in words your client uses:

```ts
import { defineConfig, field } from '@lampion-cms/core';

export default defineConfig({
  site: { name: 'Kade Cycles', url: 'https://kadecycles.example', language: 'en' },
  types: {
    contact: {
      label: 'Contact',
      amount: 'one',
      path: '/contact',
      fields: {
        heading: field.text({ label: 'Heading', required: true }),
        hours: field.openingHours({ label: 'Opening hours' }),
        phone: field.phone({ label: 'Phone number' }),
      },
    },
  },
});
```

Lampion will build the admin from that file. Your website reads the content, and TypeScript knows which fields there are.

See the [complete example](examples/bike-shop/lampion.config.ts) and [all the kinds of fields](docs/content-model.md).

## What we promise

- **Secure from the start.** Access is checked by Firebase itself, with [rules](docs/security-rules.md) that come with Lampion and are tested on every change. You never write your own.
- **Few dependencies.** The core has none. [Every one we add needs a reason](docs/dependencies.md).
- **Your content stays yours.** It is plain data in your own Firebase project, never HTML from an editor.
- **Made for everyone.** Accessible and easy to find are part of the design, not extras.

## Try it

You need [Node.js](https://nodejs.org) 24.12 or newer, and [Java](https://adoptium.net) 25 or newer. Java runs Firebase's test version on your own computer. You don't need a Firebase account, and nothing leaves your computer.

Check what you have with `node -v` and `java -version`.

```sh
git clone https://github.com/maartenvdvlugt/lampion-cms
cd lampion-cms
npm run newest
npm start
```

Wait until you see "Lampion is running", and open the admin at <http://localhost:5174>. Log in as `noor@example.com` with the password `lampion-demo`. [A short tour](docs/try-it.md) shows what you can do there.

## Work on Lampion

You need the same as above, but then the newest code instead of the newest release, and once a browser for the tests:

```sh
git switch main
npm install
npx playwright install chromium
npm test
```

The first run downloads the rest of the test version, about 190 MB in total. To run one part: `npm run typecheck`, `npm run test:core`, `npm run test:docs`, `npm run test:rules`, `npm run test:admin`, `npm run test:next` or `npm run test:starter`.

The docs are also a website with search: [docs.lampion.dev](https://docs.lampion.dev). To see your own changes to them, use `npm run docs`.

| Read this | To learn |
| --- | --- |
| [Start here](docs/README.md) | What to read first, when you build a website |
| [Set up a website with Lampion](docs/set-up.md) | From a new Firebase project to a website you can hand over |
| [Before you go live](docs/before-you-go-live.md) | Access, costs, and what is easy to forget |
| [How Lampion is built](docs/architecture.md) | Which part goes where, and why |
| [The content model](docs/content-model.md) | Types, fields, and how content is stored |
| [Ready-made sets](docs/ready-made-sets.md) | Products, events, a blog and more, to start from |
| [Lampion in a Next.js website](docs/nextjs.md) | Pages, lists, preview, and being easy to find |
| [Languages and regions](docs/languages.md) | More languages, and prices per country |
| [Forms](docs/forms.md) | A contact form, and what stops spam |
| [The security rules](docs/security-rules.md) | Who can do what, in plain language |
| [Hosting the admin](docs/hosting-the-admin.md) | Its own address, and the headers that protect it |
| [Dependencies](docs/dependencies.md) | What we build and what we borrow |
| [AGENTS.md](AGENTS.md) | Instructions for AI coding tools in this repository |
| [Build with an AI assistant](docs/ai-assistants.md) | Prompts to start, and to convert an existing website |
| [Lampion for AI tools](docs/ai-instructions-for-websites.md) | Instructions for AI coding tools in your website |

Found a security problem? Please [report it privately](SECURITY.md).

## Licence

[MIT](LICENSE)
