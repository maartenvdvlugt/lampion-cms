# Set up a website with Lampion

From nothing to a website that your client can change. You need about an hour, and some experience with a terminal and GitHub. An [AI assistant](ai-assistants.md#start) can guide you through it.

> [!WARNING]
> Lampion is in early development. Use this to try it, and not for a real client yet.

**What it costs:** nothing to start. Everything here works on Firebase's free plan (Spark) and a free plan for the website. You don't need to give a credit card to Firebase. Only [uploading photos](#uploading-photos-and-what-that-can-cost) and [plug-ins](plug-ins.md) need another plan.

**You need:** [Node.js](https://nodejs.org) 24.12 or newer, also for the website itself, [Git](https://git-scm.com), a Google account and a GitHub account.

## 1. Make the Firebase project

Firebase keeps the content and the logins. Is the website for a client? Then it is best if the project belongs to their Google account, with you as a member.

1. Open the [Firebase console](https://console.firebase.google.com) and create a project. You don't need Google Analytics.
2. Write down the **Project ID**. It is below the name, such as `kade-cycles-1a2b3`.
3. In the menu, open **Firestore** and choose **Create database**. If it asks for an edition, take **Standard**. Keep the name `(default)`.
4. Choose a location near the visitors, such as `eur3` for Europe. **You can't change this later.**
5. Choose **production mode**, and then **Create**. Now everything is closed. Step 3 puts in the real rules.
6. In the menu, open **Authentication**. On **Sign-in method**, switch on **Email/Password**. Leave "Email link" off.
7. In **Authentication**, open **Settings**. Under **Password policy**, set the minimum length to 12 and choose **Require**.
8. Also in **Settings**, under **User actions**, check that **Email enumeration protection** is on. Without it, a stranger can find out who has a login.
9. Open **Project settings** (the gear), **General**. Under **Your apps**, add a web app (`</>`). Any name is fine, and you don't need Firebase Hosting there. Keep the page open: you need `apiKey` in a moment.

The `apiKey` only says which project it is. It isn't a secret, and it gives no access. A **service account key** is something else: it opens everything. You never need one for Lampion, so never make one.

## 2. Make the website

Lampion isn't on npm yet, so you get it from GitHub:

```sh
git clone https://github.com/maartenvdvlugt/lampion-cms
cd lampion-cms
npm run newest
npm run new -- ../my-website
```

`npm run newest` gets the newest release and its packages. There is no release yet, so for now it gets the newest code.

`npm run new` asks for the name of the website, the Project ID, and your own domain if you have one. You can also give them right away, which an AI assistant has to do: `npm run new -- ../my-website "Kade Cycles" kade-cycles-1a2b3 kadecycles.com`.

Keep the folder `lampion-cms`. You need it again to [update the website](updating.md). Your website doesn't use it, and it doesn't go online.

Do you have an older Node.js that something else needs? With [nvm](https://github.com/nvm-sh/nvm), run `nvm install` and `nvm use` in each of the two folders. They say which version they want.

Then:

```sh
cd ../my-website
npm install
```

Open the folder in your editor and change two files:

- `project.ts`: paste the `apiKey` from step 1.
- `lampion.config.ts`: check `language`, such as `en` or `nl-NL`. Choose it now, because it can't change once there is content.

## 3. Put in the security rules

The rules decide who can read and change what. They come with Lampion, and are [the same for every website](security-rules.md).

```sh
npx firebase-tools login
npm run deploy:rules
```

Use the Google account that can open the Firebase project. Check the result in the console: under **Firestore**, **Rules** starts with the rules of Lampion, and **Indexes** has four of them. Wait until they say **Enabled**. That can take a few minutes.

> [!CAUTION]
> Never change these rules to make something work. Without them, anyone can change your client's website.

## 4. Make the first owner

Nobody can sign up as the owner by themselves, or a stranger could be first. So you make the first one by hand.

1. In the console, open **Authentication**, **Users**, and choose **Add user**. Fill in your email address and a long password.
2. Copy the **User UID** of that user.
3. Open **Firestore**, and choose **Start collection**. The collection ID is `team`.
4. The document ID is the **User UID** you copied. Paste it, and don't use "Auto-ID".
5. Add three fields, all of the type `string`:

| Field | Value |
| --- | --- |
| `role` | `owner` |
| `email` | your email address, in small letters |
| `name` | your name |

You invite everyone else from the admin, under **People**.

## 5. Try it on your own computer

Is the example from [Try it](try-it.md) still running? Stop it first, with Ctrl+C. Its admin has the same address, and looks the same.

In one terminal:

```sh
npm run dev
```

And in another one:

```sh
npm run admin
```

1. Open the website at <http://localhost:3000>. It says "This page isn’t on the website". That is right: nothing is published.
2. Open the admin at <http://localhost:5174>, and log in as the owner.
3. Open **Home page** and write a heading. It saves by itself.
4. Choose **Preview**. You see the page, and visitors don't.
5. Choose **Check and publish**, and then **Publish**. Load the website again: there it is.

This is the real content in your Firebase project. Only the website and the admin are still on your own computer.

Does it say "Missing or insufficient permissions" or "The security rules refused it"? Go back to step 3. Does the admin say that you have no access? Then check the document ID and `role` in step 4.

## 6. Put the website online

Choose a host that runs Next.js:

| Host | Good to know |
| --- | --- |
| [Netlify](https://www.netlify.com) | Free for businesses too. The free plan has a monthly limit, and the website stops for the rest of the month when it is used up |
| [Vercel](https://vercel.com) | The free plan isn't allowed for a business or a client, only for yourself |
| [Firebase App Hosting](https://firebase.google.com/docs/app-hosting) | Everything in one Firebase project, but it needs the pay-as-you-go plan (Blaze) with a credit card. Not tested with Lampion yet |

**Why not Firebase for everything?** The free Firebase Hosting only serves finished files, and this website needs a server for preview and for new content after publishing. That is fine for the admin, in step 7. App Hosting does have a server, with an amount of free use each month. But its servers each [remember pages on their own, and forget them when they restart](https://firebase.google.com/docs/app-hosting/configure-server-caching). So visitors could see old text again after you publish. In January 2027, Next.js 16 also wasn't in its [list of supported versions](https://firebase.google.com/docs/app-hosting/frameworks-tooling).

With Netlify:

1. Put the folder of your website on GitHub, in a new repository. It can be private. The folder `lampion` belongs in it.
2. In Netlify, choose **Add new project**, **Import an existing project**, and choose the repository. Netlify sees that it is Next.js, so you don't have to fill in anything.
3. You get an address, such as `https://my-website.netlify.app`. Change it if you like, or connect your own domain.
4. Put that address in `lampion.config.ts`, as `url`, if it isn't there yet. Commit and push. Netlify puts the new version online by itself.

Does the address change later, for example to your own domain? Then do step 4 again, and step 7 too.

## 7. Put the admin online

The admin goes on Firebase Hosting, which is free too. It has [its own address](hosting-the-admin.md), so nothing on the website can reach its login.

```sh
npm run deploy:admin
```

It is now at `https://<Project ID>.web.app`. Commit and push `firebase.json` if it changed: it says which website the admin may talk to.

### An own address for the admin

Do you have your own domain? Then give the admin an address that your client can remember, such as `https://admin.kadecycles.com`. That is free too.

1. In the Firebase console, open **Hosting**, and add a custom domain: `admin.kadecycles.com`.
2. Firebase shows records, usually one of the type `TXT` and one of the type `A`. Put them in the DNS settings at the company where you have your domain. Many of them only want `admin` as the name. Leave the records there, also later.
3. Wait until Firebase says that it is connected. That often takes an hour, and at most a day.
4. Open **Authentication**, **Settings**, **Authorized domains**, and add `admin.kadecycles.com`. Then links in emails work.
5. In `project.ts`, change the address behind `const admin`. It is only there.
6. Run `npm run deploy:admin`, and commit and push. Plug-ins? Then also `npm run deploy:plugins`.

From then on, use only the new address. At the old one you can log in, but **Preview** doesn't work there.

**Why not `kadecycles.com/admin`?** Then every script on the website, also one from someone else, could use the login of an editor. The admin refuses to open there.

## 8. Check it

- [ ] Log in to the admin at its own address, and not on your own computer.
- [ ] Change a page. **Preview** shows it, and the website doesn't yet.
- [ ] Publish it. The website shows it when you load the page again.
- [ ] Publish a news post, and change its address under **In Google**. The old address goes to the new one.
- [ ] Open the admin in a private window. Without a login you see nothing.
- [ ] Search for a word from the new page. The website finds it.
- [ ] Open `/sitemap.xml` on the website. Every page is in it, with the right address.
- [ ] Turn off your mouse: you can reach and use everything on the website with Tab and Enter.
- [ ] On a phone, everything fits and is easy to read.

Automatic checks find only some accessibility problems. Lighthouse, in the developer tools of Chrome, is a good start.

Will real visitors use it? Then also go through [Before you go live](before-you-go-live.md).

## 9. Make it yours

- **The look:** `app/Show.tsx` and `app/website.css`. See [Lampion in a Next.js website](nextjs.md).
- **What can be changed:** `lampion.config.ts`. See [the content model](content-model.md). Run `npm run deploy:admin` after a change, so that the admin knows it too.
- **Pages for members:** visitors can sign up and log in. See [Pages for members](nextjs.md#pages-for-members).
- **Extras that need a key:** see [Plug-ins](plug-ins.md).
- **With an AI assistant:** the new website has an `AGENTS.md` that explains Lampion to it. See [Build with an AI assistant](ai-assistants.md) for prompts to copy.

## 10. Hand it over

1. Invite your client in the admin, under **People**, as an owner.
2. Fill in `help` in `admin/main.ts`, and run `npm run deploy:admin`. Under **Help** your client then sees who to call, next to short answers to common questions.
3. Put the admin on the home screen of their phone. **Help** explains how.
4. In the Firebase console, **Project settings**, **Users and permissions**, make your client an owner of the project.
5. Look at who else is in that list. Everyone there can do everything, whatever their role in Lampion.
6. Switch on [2-step verification](https://myaccount.google.com/security) for your own Google account, and ask everyone in that list to do the same. Whoever gets into one of those accounts has the whole website.

## Uploading photos, and what that can cost

On the free plan, photos are files of the website itself or have an `https` address. Name them under [`photos`](content-model.md#photos-and-files) in `lampion.config.ts`, and editors can choose them. Uploading needs Cloud Storage, and that is only on Firebase's pay-as-you-go plan (Blaze), with a credit card. A small website usually stays within what is free, but there is **no maximum**: if something goes wrong, the bill keeps growing.

So first set an alert, in the [Google Cloud console](https://console.cloud.google.com/billing/budgets):

1. Choose the billing account of your project, and then **Create budget**.
2. Choose **Alerts only**, and a name.
3. Limit the scope to this project, with a monthly time range.
4. Fill in a low amount, such as 5. You get an email at 50, 90 and 100 percent.
5. Let the emails go to the billing admins, and check that someone reads that mailbox.

> [!IMPORTANT]
> An alert warns you, and stops nothing. It can also come hours late. Google's spend caps don't cover the database, storage or hosting.

Then switch on uploading:

1. In the Firebase console, open **Storage** and choose **Get started**. Choose a location near the visitors. Storage has its own free amount, but only in `us-central1`, `us-east1` and `us-west1`.
2. Copy the name of the bucket, without `gs://`. In `project.ts`, take the `//` away before `storageBucket`, and check that the name is the same.
3. Run `npm run deploy:storage`. Say yes when it asks whether Storage may read the database: the rules look there who is on the team.
4. Commit and push, and run `npm run deploy:admin`.
5. In the admin, open **Settings**, choose **Blaze** and switch on uploading. Then add a photo in **Media**.

Stay on the free plan if you don't need uploads. When the free use of a day is finished, Firebase stops until the next day, and nobody gets a bill.
