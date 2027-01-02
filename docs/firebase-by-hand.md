# Set up Firebase by hand

[One command](set-up.md#2-set-up-firebase) does all of this for you. Use this page to do it yourself in the Firebase console, to understand a part, or to finish what the command couldn't.

First [make the website](set-up.md#1-make-the-website). You can mix the two: the command keeps what you did by hand, and does the rest.

## 1. Make the project

1. Open the [Firebase console](https://console.firebase.google.com) and create a project. You don't need Google Analytics.
2. Write down the **Project ID**. It is below the name, such as `kade-cycles-1a2b3`.
3. In the menu, open **Firestore** and choose **Create database**. If it asks for an edition, take **Standard**. Keep the name `(default)`.
4. Choose a location near the visitors, such as `eur3` for Europe. **You can't change this later.**
5. Choose **production mode**, and then **Create**. Now everything is closed. Step 2 puts in the real rules.
6. In the menu, open **Authentication**. On **Sign-in method**, switch on **Email/Password**. Leave "Email link" off.
7. In **Authentication**, open **Settings**. Under **Password policy**, set the minimum length to 12 and choose **Require**.
8. Also in **Settings**, under **User actions**, check that **Email enumeration protection** is on. Without it, a stranger can find out who has a login.
9. Open **Project settings** (the gear), **General**. Under **Your apps**, add a web app (`</>`). Any name is fine, and you don't need Firebase Hosting there. Keep the page open: you need `apiKey` in a moment.

The `apiKey` only says which project it is. It isn't a secret, and it gives no access. A **service account key** is something else: it opens everything. You never need one for Lampion, so never make one.

Then, in the folder of the website, paste the `apiKey` in `project.ts`. Is `my-project` still in there? Change it to your Project ID, also in `.firebaserc`.

## 2. Put in the security rules

The rules decide who can read and change what. They come with Lampion, and are [the same for every website](security-rules.md).

```sh
npx firebase-tools login
npm run deploy:rules
```

Use the Google account that can open the Firebase project. Check the result in the console: under **Firestore**, **Rules** starts with the rules of Lampion, and **Indexes** has four of them. Wait until they say **Enabled**. That can take a few minutes.

> [!CAUTION]
> Never change these rules to make something work. Without them, anyone can change your client's website.

## 3. Make the first owner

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

Then go on with [Try it on your own computer](set-up.md#3-try-it-on-your-own-computer).
