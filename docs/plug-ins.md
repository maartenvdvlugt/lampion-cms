# Plug-ins

A plug-in does something that a browser can't do safely, because it needs a secret key. It is a small piece of code that runs at Google, in your own Firebase project. Everything in Lampion works without them.

| Plug-in | What it does | For whom |
| --- | --- | --- |
| [Website update](#build-the-website-after-publishing) | Lets Netlify, Vercel or Cloudflare build the website again after someone publishes | Websites of finished files, such as one made with Astro or Eleventy. **Not for Next.js**, which [refreshes by itself](nextjs.md) |
| [Emails](#send-emails) | Sends an email to people on the team for each new message from a [form](forms.md), through AhaSend, Lettermint or Resend. Can also send [invitations and login emails in your own words](#login-emails-and-invitations-in-your-own-words) | Websites with a contact form, or with members |

There is no shop with plug-ins from others. Every plug-in is part of Lampion, so its code is reviewed like the rest.

## Before you start

Plug-ins need Firebase's paid plan (Blaze), with a credit card. A small website usually stays within what is free, but there is **no maximum**. First read [what a website can cost](costs.md), and set [a budget alert](set-up.md#uploading-photos-and-what-that-can-cost).

Then set the plan in the admin: **Settings**, **Blaze**. The settings of the plug-ins appear below it.

## Keys

A key gives access to your account at another service. So:

- You store it once, with Firebase's command line tool. It goes straight to Google's Secret Manager, and is never in the code, the database or a browser.
- Nobody sees it in the admin, also not an owner.
- Never put it in `lampion.config.ts`, a `.env` file, a chat or an AI tool.
- Did it get out? Make a new one at the service, delete the old one there, and store the new one the same way.

> [!CAUTION]
> Everyone in **Users and permissions** of the Firebase project can read the keys. So that list matters even more with plug-ins.

## Build the website after publishing

A website of finished files only changes when it is built again. This plug-in asks your host to do that.

### 1. Get the address at your host

| Host | Where |
| --- | --- |
| Netlify | **Project configuration**, **Build & deploy**, **Build hooks** |
| Vercel | **Settings**, **Git**, **Deploy Hooks** |
| Cloudflare | **Settings**, **Builds**, **Deploy Hooks** |

Make one for the branch that your website uses, and call it "Lampion". You get a long address. Treat it as a key: whoever has it can start builds.

### 2. Switch it on in the config

```ts
// lampion.config.ts
export default defineConfig({
  // …
  plugins: {
    region: 'europe-west1',
    rebuild: { host: 'netlify' }, // or 'vercel' or 'cloudflare'
  },
});
```

`region` is where Google runs the plug-in. Choose one near your database, whose location is in the Firebase console under **Firestore**. For `eur3` that is `europe-west1`, and for `nam5` it is `us-central1`. For other locations, use the same name.

### 3. Store the address

```sh
npx firebase-tools functions:secrets:set LAMPION_REBUILD_ADDRESS
```

It asks for the value. Paste the address there. You don't see it while you paste. Don't type it in the command itself, because your terminal remembers commands.

### 4. Put it online

```sh
npm run deploy:rules
npm run deploy:plugins
npm run deploy:admin
```

The first time, Google switches on a few services, and that can take some minutes. If it says that a permission isn't ready yet, wait a few minutes and run the same command again. When it asks how many days to keep old container images, take the number it proposes.

### 5. Try it

In the admin, open **Settings** and choose **Update the website now**. It says **Works** within a minute, and your host shows a new build.

### Good to know

- **It waits a minute.** An editor often publishes a few things in a row, and that becomes one build. Hosts count builds or build minutes, so look at what your plan allows.
- **The host says yes before it builds.** So "Works" means that the build started. Let your host send you an email when a build fails.
- **Visitors wait for the build.** Usually a few minutes. The admin says so after publishing.

## Send emails

Firebase sends the emails about passwords by itself, with a standard text. For other emails, or for your own text, you need a service that is made for it, because an email from an unknown server ends up in the spam folder.

### 1. Choose a service

| Service | Where | Good to know |
| --- | --- | --- |
| [AhaSend](https://ahasend.com) | Europe | You also need the id of your account |
| [Lettermint](https://lettermint.co) | Europe | |
| [Resend](https://resend.com) | United States | The emails, with names and addresses of visitors, are stored in the United States. Say so in the privacy notice |

Look at what each costs, and how many emails are free. The service handles personal data for your client, so your client needs an agreement with them. All three offer one.

Make the account in the name of your client. Then, at the service:

1. Add the domain of the website, and put the records that you get at the company where the domain is registered. That proves that the emails are really yours. Wait until the service says that the domain is confirmed.
2. Make an API key that can **only send**, and only for this domain when the service offers that.

### 2. Switch it on in the config

```ts
// lampion.config.ts
plugins: {
  region: 'europe-west1',
  email: {
    service: 'lettermint', // or 'ahasend' or 'resend'
    from: 'website@example.com', // on the domain that you confirmed
    // account: '3f2b8c1e-…', // only for AhaSend
    // color: '#1f5c4a', // of the button in login emails and invitations
  },
},
```

People see the name of the website as the sender.

### 3. Store the key, and put it online

```sh
npx firebase-tools functions:secrets:set LAMPION_EMAIL_KEY
npm run deploy:rules
npm run deploy:plugins
npm run deploy:admin
```

### 4. Try it

In the admin, open **Settings** and choose **Send me a test email**. It goes to the address you log in with. Check that it arrives, and not in the spam folder.

### An email for each message

After a test that worked, **Settings** has a list of the team under **Email for a new message**. Choose at most five people.

- The email has what the visitor filled in, as plain text. Replying goes to the visitor.
- After 10 messages in an hour, or 30 in a day, no more emails are sent until later. The last one says so. All messages are always in **Messages**.
- Someone who leaves the team gets no more emails.
- The admin deletes old messages, and the emails stay in the mailbox. Say that in the privacy notice, or ask people to delete them too.

### Login emails and invitations in your own words

After a test that worked, an owner can switch on **Own login emails and invitations**. There are three emails: for a new password, to confirm an email address, and for an invitation for the team. Each has a good text in English and Dutch to start with.

An owner changes the words below that switch, for each language of the website, and sees right away what people get. Lampion adds the name of the website and the link. The words are plain text, so nobody can break the email or change where the button goes.

- **Firebase takes over when something is wrong.** After an email that fails, Firebase sends its standard emails for an hour, or until a test works. The same happens after 30 login emails in an hour or 100 in a day. So people can always choose a new password.
- Someone gets at most three of these emails an hour. After the third, Firebase sends its standard emails for the rest of that hour, to everyone. Who asks again from the same screen also gets that one.
- Visitors only get them when the website has the same `plugins` in its config, so put the website online again too.
- The page behind the button is still Firebase's own, in the language of the email. To go back to your website after that, its domain has to be in [the authorized domains](nextjs.md).
- Choosing the free plan in **Settings** switches them off.

Before you stop using the plug-in, switch this off.

## When something is wrong

| The admin says | What to do |
| --- | --- |
| No answer | The plug-in isn't installed. Check that it is in `lampion.config.ts`, and run `npm run deploy:plugins` again. For test emails: you can send five in an hour |
| The key is missing or wrong | Store it again with `functions:secrets:set`, and then run `npm run deploy:plugins`. A plug-in only sees a new key after that |
| The service refused it | For a build: the address was deleted at the host, so make a new one and store it. For emails: check the key, whether the domain is confirmed, and whether `from` is on that domain |
| Firebase doesn't let us make login links | In the Google Cloud console, open **IAM** and give the account of the plug-in (`…-compute@developer.gserviceaccount.com`) the role **Firebase Authentication Admin** |
| The service didn't answer | It tried three times. Try again later |

More is in the Google Cloud console, under **Logs Explorer**. Lampion never writes a key there.

## Stop using one

1. Take it out of `lampion.config.ts`, and run `npm run deploy:plugins` and `npm run deploy:admin`. Firebase asks whether it may delete the function. Say yes.
2. Run `npx firebase-tools functions:secrets:destroy LAMPION_REBUILD_ADDRESS`, or the same with `LAMPION_EMAIL_KEY`.
3. Delete the key at the service too.

Was it the last one, so that `plugins` is no longer in the config? Then run `npx firebase-tools functions:delete lampion` instead of `npm run deploy:plugins`.

## How they stay safe

A plug-in goes around [the security rules](security-rules.md), so it gets as little room as possible:

- It has no address on the internet. It only starts when something changes in the database, and the security rules decide who may change that.
- It only sends to the address of the service you chose, and that address is fixed in the code. Your config can only choose from the list.
- It counts what it does, and stops at a limit.
- It runs on one computer at a time, so a mistake or a flood can't start hundreds of them.
- Each plug-in asks for its own key only. That guards against a mistake in one of them, and isn't a wall: functions in one Firebase project share the same rights.

[The threat model](threat-model.md) says what someone could try, and which test stops it.
