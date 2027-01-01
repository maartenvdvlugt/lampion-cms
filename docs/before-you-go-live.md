# Before you go live

Go through this list for every website, before real visitors and a real client use it.

> [!WARNING]
> Lampion is in early development. Use this to try it, and not for a real client yet.

## Who has access

Everyone in the Firebase project can do everything, whatever their role in Lampion. So that list matters most.

- [ ] In the Firebase console, **Project settings**, **Users and permissions** only has people who need to be there.
- [ ] Each of them has [2-step verification](https://myaccount.google.com/security) on for their Google account. Whoever gets into one of those accounts has the whole website.
- [ ] Nobody made a service account key. It goes around every security rule, and you never need one for Lampion.
- [ ] Everyone who uses the admin has their own login. Invite them under **People**, and don't share a password.
- [ ] In **Authentication**, **Settings**, passwords need at least 12 characters, and **Email enumeration protection** is on.

## The database is closed

- [ ] In **Firestore**, **Rules** shows [the rules of Lampion](security-rules.md), without changes. Not sure? Run `npm run deploy:rules` again.
- [ ] The three **Indexes** say **Enabled**.
- [ ] Open the admin in a private window. Without a login you see nothing.

## The admin is protected

- [ ] The admin has [its own address](hosting-the-admin.md#its-own-address), and isn't in a folder of the website.
- [ ] It sends [the headers](hosting-the-admin.md#headers). With `npm run deploy:admin` on Firebase Hosting this is done for you. On another host, check it.
- [ ] Someone will [update Lampion](updating.md) when there is a security update. The `help` option in `admin/main.ts` has their email address, so an owner can write them.
- [ ] The address of the admin is in **Authentication**, **Settings**, **Authorized domains**. An address of Firebase itself, such as `web.app`, is in there already.

## What it can cost

- [ ] You know which plan the Firebase project has. On the free plan (Spark) nobody gets a bill, but Firebase stops until the next day when the free use of a day is finished.
- [ ] On the paid plan (Blaze) there is **no maximum**. You have set [a budget alert](set-up.md#uploading-photos-and-what-that-can-cost), and someone reads that mailbox.
- [ ] You know that anyone can read public content as often as they like, and that [Firebase counts every read](costs.md).
- [ ] The free plan of your website's host may be used for a business. [Not every host allows that](set-up.md#6-put-the-website-online).

## Visitors can find and use it

- [ ] `url` in `lampion.config.ts` is the address that visitors will use, and not a temporary one. Search engines get this address.
- [ ] The home page has a **Title in Google** in the admin that says what the business does, and where.
- [ ] `/sitemap.xml` on the website has every page, with that address.
- [ ] You can reach and use everything with Tab and Enter, without a mouse.
- [ ] On a phone, everything fits and is easy to read.
- [ ] Every photo has a description, or is marked as decoration. **Accessibility** in the admin shows which ones don't, with more tips.
- [ ] You checked the design too, with the list in [Accessibility](accessibility.md#what-you-check-yourself).

## The contact form works

Only for a website with [a form](forms.md).

- [ ] The forms are open. You sent yourself a message, and it arrived.
- [ ] The privacy notice says what you ask, why, and how long you keep it. With [emails for messages](plug-ins.md#send-emails), it also names the email service.

## Pages for members are closed

Only for a website where [visitors log in](nextjs.md#pages-for-members).

- [ ] The domain of the website is in **Authentication**, **Settings**, **Authorized domains**.
- [ ] In the admin, under **Settings**, an owner chose who can become a member. With open sign-up, anyone with an email address gets in.
- [ ] Open a page for members in a private window. You see that it is for members, and nothing of what is on it.
- [ ] Photos for members were uploaded after the page became members-only. Others stay public.
- [ ] The privacy notice says that you keep the name and email address of members, and why.

## The plug-ins work

Only for a website with [plug-ins](plug-ins.md).

- [ ] Each one works in **Settings**. A test email arrived, and not in the spam folder.
- [ ] With your own login emails: you chose a new password yourself with the link in one, as a team member and as a visitor.
- [ ] No key is in the code, in a `.env` file or in a chat.
- [ ] The account at the service belongs to your client, and asks for more than a password.

## Your client can take over

- [ ] Your client is an owner in Lampion, and [an owner of the Firebase project](set-up.md#10-hand-it-over).
- [ ] On the paid plan, the bill goes to your client and not to you.
- [ ] They changed and published something themselves, while you watched.
- [ ] They know how to put the old version back.
- [ ] They know who to call when something is wrong.

## Once in a while

- [ ] Look at who is in **People** and in **Users and permissions**. Remove who left.
- [ ] Look at **Usage and billing** in the Firebase console. Is it much more than last month? Find out why.
