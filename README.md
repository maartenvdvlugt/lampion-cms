<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/lampion-logo-on-dark.svg">
  <img src="docs/images/lampion-logo.svg" alt="Lampion" width="260">
</picture>

**The CMS you can hand over.**

You build a website for someone. With Lampion, they can change the text, photos and prices themselves, without calling you and without seeing a database. It runs on your own Firebase project.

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
npm install
npm start
```

The first time, this downloads Firebase's test version. Wait until you see "Lampion is running". Then:

1. Open the admin at <http://localhost:5174>. Log in as `noor@example.com` with the password `lampion-demo`.
2. Open **Repairs** and change a price. It saves by itself.
3. Choose **Preview** to see the page with your change. Visitors don't see it yet.
4. Choose **Check and publish**, and then **Publish**.
5. Choose **See it** to open the example website with your new price. Or choose **Put the old version back**. **History** has every version.
6. Open **News** and choose **New post**. Or open **Bikes for sale**, move a bike with the arrows, and choose **Publish order**.
7. Open **People** and invite someone. Nothing is really sent: the test version keeps the email to confirm the address, and prints its link in your terminal.
8. Open **Settings**, choose **Blaze** and switch on uploading. Then add a photo in **Media**. Here it is free: nothing is sent to Google.

The website is plain HTML. To see the same one [made with Next.js](docs/nextjs.md), use `npm run start:next` instead.

To see the admin as on a phone, make the window narrow. Everything you change is gone when you stop with Ctrl+C.

## Work on Lampion

You need the same as above, and once a browser for the tests:

```sh
npx playwright install chromium
npm test
```

The first run downloads the rest of the test version, about 190 MB in total. To run one part: `npm run typecheck`, `npm run test:core`, `npm run test:rules`, `npm run test:admin`, `npm run test:next` or `npm run test:starter`.

| Read this | To learn |
| --- | --- |
| [Set up a website with Lampion](docs/set-up.md) | From a new Firebase project to a website you can hand over |
| [How Lampion is built](docs/architecture.md) | Which part goes where, and why |
| [The content model](docs/content-model.md) | Types, fields, and how content is stored |
| [Ready-made sets](docs/ready-made-sets.md) | Products, events, a blog and more, to start from |
| [Lampion in a Next.js website](docs/nextjs.md) | Pages, lists, preview, and being easy to find |
| [Languages and regions](docs/languages.md) | More languages, and prices per country |
| [Forms](docs/forms.md) | A contact form, and what stops spam |
| [The security rules](docs/security-rules.md) | Who can do what, in plain language |
| [The threat model](docs/threat-model.md) | What someone could try, and what stops them |
| [The security review](docs/security-review.md) | How we look for mistakes, and how you can |
| [What a website can cost](docs/costs.md) | What is free, and how to avoid a surprise |
| [Hosting the admin](docs/hosting-the-admin.md) | Its own address, and the headers that protect it |
| [Dependencies](docs/dependencies.md) | What we build and what we borrow |
| [AGENTS.md](AGENTS.md) | Instructions for AI coding tools in this repository |
| [Lampion for AI tools](docs/ai-instructions-for-websites.md) | Instructions for AI coding tools in your website |

Found a security problem? Please [report it privately](SECURITY.md).

## Licence

[MIT](LICENSE)
