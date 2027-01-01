<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/lampion-logo-on-dark.svg">
  <img src="docs/images/lampion-logo.svg" alt="Lampion" width="260">
</picture>

**The CMS you can hand over.**

You build a website for someone. With Lampion, they can change the text, photos and prices themselves, without calling you and without seeing a database. It runs on your own Firebase project.

> [!WARNING]
> Lampion is in early development. You can't install it yet. This repository now has the foundation: the content model and the security rules. The admin comes next.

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
        phone: field.text({ label: 'Phone number', format: 'phone' }),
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

## Work on Lampion

You need [Node.js](https://nodejs.org) 24.12 or newer, and [Java](https://adoptium.net) 25 or newer. Java runs Firebase's test database on your own computer. You don't need a Firebase account.

```sh
npm install
npm test
```

The first run downloads the test database, about 190 MB. To run one part: `npm run typecheck`, `npm run test:core` or `npm run test:rules`.

| Read this | To learn |
| --- | --- |
| [How Lampion is built](docs/architecture.md) | Which part goes where, and why |
| [The content model](docs/content-model.md) | Types, fields, and how content is stored |
| [The security rules](docs/security-rules.md) | Who can do what, in plain language |
| [Dependencies](docs/dependencies.md) | What we build and what we borrow |
| [AGENTS.md](AGENTS.md) | Instructions for AI coding tools in this repository |
| [Lampion for AI tools](docs/ai-instructions-for-websites.md) | Instructions for AI coding tools in your website |

Found a security problem? Please [report it privately](SECURITY.md).

## Licence

[MIT](LICENSE)
