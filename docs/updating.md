# Update Lampion

When there is a newer version, the owners of a website see it in the admin, above the pages. A button writes you an email. **Settings** always says which version a website has.

There are two kinds of message:

- **A new version.** An owner can put it away with "Not now", until the next one.
- **A security update.** It stays until the website has it. Do these first.

The number says what to expect. From 1.0.0 to 1.0.1 is a fix, and to 1.1.0 is something new. To 2.0.0 asks work from you, and [the release](https://github.com/maartenvdvlugt/lampion-cms/releases) says what. Versions that start with 0 are a preview. A preview changes without a new number, so the admin doesn't tell you. Update it whenever you like.

## Update a website

You need the folder of Lampion, and the folder of the website with everything committed in Git. Then you can always go back.

1. In the folder of Lampion, get the newest release, and give it to the website:

   ```sh
   npm run newest
   npm run update -- ../my-website
   ```

2. In the folder of the website, install it and look at it:

   ```sh
   npm install
   npm run typecheck
   npm run dev
   npm run admin
   ```

3. Look at what changed with `git diff`. Then put it online, in this order:

   ```sh
   npm run deploy:rules
   npm run deploy:admin
   ```

   Do you use uploads? Then also `npm run deploy:storage`. Plug-ins? Then also `npm run deploy:plugins`.

4. Commit and push, so that your host makes the website again.
5. Ask everyone who has the admin open to load it again. An old one can be refused by the new rules, and then it says that it can't save.

> [!WARNING]
> Put the rules online too, also when you don't see why. They are the protection of the website, and a security update is often in there.

## What it changes, and what not

| Changed | Not changed |
| --- | --- |
| The packages in the folder `lampion`, and their lines in `package.json` | `lampion.config.ts`, `lampion.ts` and everything in `app` |
| The security rules in the folder `firebase`. They are the same for every website | `AGENTS.md`, with the instructions for AI tools. The newest text is [here](ai-instructions-for-websites.md) |
| `firebase.json`: what the new version needs in the headers of the admin. Your own additions stay | Your other packages, such as Next.js |

## Next.js

`npm run update` doesn't change Next.js, React or your other packages. Look for security updates of those yourself: `npm audit` in the folder of the website shows them, and GitHub can [make them by itself](https://docs.github.com/en/code-security/dependabot/dependabot-security-updates/configuring-dependabot-security-updates).

## What the admin asks, and what it tells

Once a day, the browser of an owner reads [one small file](https://docs.lampion.dev/updates.json) on this website. It holds two version numbers: the newest, and the oldest without a known security problem. The admin compares them by itself.

It doesn't send your version, the name of the website, or who is logged in. As with every address on the internet, the host of that file, GitHub Pages, can see the IP address of the browser and the address of the admin. Lampion doesn't get to see those.

Would you rather not? Then switch it off. You have to look for new versions yourself then, for example with **Watch**, **Custom**, **Security alerts** on GitHub.

```ts
// admin/main.ts
startAdmin(document.getElementById('app')!, {
  …
  updates: false,
});
```

The address is also in `connect-src` of [the headers](hosting-the-admin.md#headers). Without it there, the admin works, and never hears about a new version.
