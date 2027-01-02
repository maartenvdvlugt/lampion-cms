# Set up a website with Lampion

From nothing to a website that your client can change. You need about an hour, and some experience with a terminal and GitHub. An [AI assistant](ai-assistants.md#start) can guide you through it.

> [!WARNING]
> Lampion is in early development. Use this to try it, and not for a real client yet.

**What it costs:** nothing to start. Everything here works on Firebase's free plan (Spark) and a free plan for the website. You don't need to give a credit card to Firebase. Only [uploading photos](#uploading-photos-and-what-that-can-cost) and [plug-ins](plug-ins.md) need another plan.

**You need:** [Node.js](https://nodejs.org) 24.12 or newer, also for the website itself, [Git](https://git-scm.com), a Google account and a GitHub account.

## 1. Make the website

Lampion isn't on npm yet, so you get it from GitHub:

```sh
git clone https://github.com/maartenvdvlugt/lampion-cms
cd lampion-cms
npm run newest
npm run new -- ../my-website
```

`npm run newest` gets the newest release and its packages. There is no release yet, so for now it gets the newest code.

`npm run new` asks for the name of the website, the Project ID, and your own domain if you have one. No Firebase project yet? Then leave the Project ID empty: step 2 makes one. You can also give them right away, which an AI assistant has to do: `npm run new -- ../my-website "Kade Cycles" kade-cycles-1a2b3 kadecycles.com`.

Keep the folder `lampion-cms`. You need it again to [update the website](updating.md). Your website doesn't use it, and it doesn't go online.

Do you have an older Node.js that something else needs? With [nvm](https://github.com/nvm-sh/nvm), run `nvm install` and `nvm use` in each of the two folders. They say which version they want.

Then open the new folder in your editor, and check `language` in `lampion.config.ts`, such as `en` or `nl-NL`. Choose it now, because it can't change once there is content.

## 2. Set up Firebase

Firebase keeps the content and the logins. One command does it, in the folder of Lampion:

```sh
npm run setup -- ../my-website
```

1. **Log in to Google** in your browser, when it asks. Is the website for a client? Then it is best if the project belongs to their Google account, with you as a member.
2. **Answer the questions:** which project, where the database goes, and who is the first owner. Choose a location near the visitors, because **you can't change it later**.
3. **Read what it will do**, and type `yes`. Before that, nothing changes.
4. **Open the email from Firebase** and choose a password of at least 12 characters. It can be in the spam.

It makes the project, a closed database with [the security rules](security-rules.md), the settings for logging in, and the first owner. It also fills in `project.ts`. It stays on the free plan, and leaves a project alone that something else uses.

Did it stop halfway? Run it again. It looks at what is there, and only does the rest.

> [!NOTE]
> This command is new. It is tested with a stand-in for Google, and not yet with a real project. Does something go wrong? [Do it by hand](firebase-by-hand.md), and [tell us](https://github.com/maartenvdvlugt/lampion-cms/issues).

**The first time with Firebase?** Google wants you to accept its terms, and only you can do that, in the browser. The command stops and gives you the page. Then run it again.

**What it uses:** the login of Google's own Firebase command line. It makes no service account key, and never asks for or shows a password. That login can change all your Google projects, and it stays on this computer. Is the computer shared, or are you finished? Then run `npx firebase logout` here.

**Without questions**, for an AI assistant. This only says what it would do. With `--yes` behind it, it does it:

```sh
npm run setup -- ../my-website --project kade-cycles-1a2b3 --location eur3 --owner-email kim@kadecycles.com --owner-name "Kim"
```

Do you want to click through it yourself, or see what each part is for? [Set up Firebase by hand](firebase-by-hand.md).

Then, in the folder of the website:

```sh
cd ../my-website
npm install
```

## 3. Try it on your own computer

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

Does it say "Missing or insufficient permissions" or "The security rules refused it"? Wait a few minutes, because new indexes need time. Still there, or does the admin say that you have no access? Run `npm run setup` again: it checks everything.

## 4. Put the website online

Choose a host that runs Next.js:

| Host | Good to know |
| --- | --- |
| [Netlify](https://www.netlify.com) | Free for businesses too. The free plan has a monthly limit, and the website stops for the rest of the month when it is used up |
| [Vercel](https://vercel.com) | The free plan isn't allowed for a business or a client, only for yourself |
| [Firebase App Hosting](https://firebase.google.com/docs/app-hosting) | Everything in one Firebase project, but it needs the pay-as-you-go plan (Blaze) with a credit card. Not tested with Lampion yet |

**Why not Firebase for everything?** The free Firebase Hosting only serves finished files, and this website needs a server for preview and for new content after publishing. That is fine for the admin, in step 5. App Hosting does have a server, with an amount of free use each month. But its servers each [remember pages on their own, and forget them when they restart](https://firebase.google.com/docs/app-hosting/configure-server-caching). So visitors could see old text again after you publish. In January 2027, Next.js 16 also wasn't in its [list of supported versions](https://firebase.google.com/docs/app-hosting/frameworks-tooling).

With Netlify:

1. Put the folder of your website on GitHub, in a new repository. It can be private. The folder `lampion` belongs in it.
2. In Netlify, choose **Add new project**, **Import an existing project**, and choose the repository. Netlify sees that it is Next.js, so you don't have to fill in anything.
3. You get an address, such as `https://my-website.netlify.app`. Change it if you like, or connect your own domain.
4. Put that address in `lampion.config.ts`, as `url`, if it isn't there yet. Commit and push. Netlify puts the new version online by itself.

Does the address change later, for example to your own domain? Then do that again, and step 5 too.

## 5. Put the admin online

The admin goes on Firebase Hosting, which is free too. It has [its own address](hosting-the-admin.md), so nothing on the website can reach its login.

```sh
npm run deploy:admin
```

Does it say that you have to log in? Run `npx firebase-tools login` first.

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

## 6. Check it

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

## 7. Make it yours

- **The look:** `app/Show.tsx` and `app/website.css`. See [Lampion in a Next.js website](nextjs.md).
- **What can be changed:** `lampion.config.ts`. See [the content model](content-model.md). Run `npm run deploy:admin` after a change, so that the admin knows it too.
- **Pages for members:** visitors can sign up and log in. See [Pages for members](nextjs.md#pages-for-members).
- **Extras that need a key:** see [Plug-ins](plug-ins.md).
- **With an AI assistant:** the new website has an `AGENTS.md` that explains Lampion to it. See [Build with an AI assistant](ai-assistants.md) for prompts to copy.

## 8. Hand it over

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
