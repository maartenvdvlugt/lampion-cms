# The threat model

What someone could try against a Lampion website, what stops them, and which test proves it. Read it before you change something, so that a mistake is found while you build and not by a stranger.

**Every change keeps this page true.** A new collection, path, kind of field or way for a stranger to send something gets its place here, in the same pull request. `npm run test:core` fails when a path in the rules is missing in [what is stored](#what-is-stored), or when a test that is named here doesn't exist.

Why is this public? The code and the rules are public too, so an attacker can find all of this out. Writing it down helps the people who build and check Lampion.

> [!IMPORTANT]
> So a weakness is never described here before it is fixed. Found something that isn't stopped yet? [Report it privately](../SECURITY.md), and add it here afterwards.

## Where trust stops

| Border | Who is on the other side | What guards it |
| --- | --- | --- |
| Firebase | Anyone, with or without a login, also without our website or admin | [The security rules](security-rules.md). Nothing else |
| The content | Whoever could write it, also around the admin | `parseItem` in `packages/core`. The rules only check the wrapper |
| The admin | Other websites, and scripts on your own website | [Its own address and its headers](hosting-the-admin.md) |
| The preview | Any website that puts yours in a frame, or the other way round | `packages/core/src/preview.ts` checks the sender in both directions |
| The website's server | Anyone can call `/lampion/refresh`, `/lampion/search` and `/lampion/file`, and ask for a preview or a page for members | None of them has any rights. They read what a stranger can read, or what the visitor who asks can read with their own login |
| The plug-ins | Who may start one is decided by the rules. On the other side is the service, such as a host or an email service | They go around the rules, so they [get as little room as possible](plug-ins.md#how-they-stay-safe). No address on the internet, a fixed address to send to, and one key each |
| The Firebase project | The people in **Users and permissions** | Only their Google account. They can do everything |
| The computer of the developer | Every program there, such as an AI assistant | The Google login of Firebase's command line stays in the folder of that person, until they log out. `npm run setup` uses it, and only for what it says first |
| The file with the newest version | Who can change docs.lampion.dev | Two version numbers, and nothing else. All words and links are in the admin |
| Packages from others | Their makers, and whoever takes over their account | [Few of them](dependencies.md), fixed versions, and a week of waiting before an update |

## What is stored

| Path | Who can read it | Who can change it |
| --- | --- | --- |
| `team` | Owners, and you your own record | Owners. You only your own name and language, and `upload`. Joining needs an invitation. With `upload`, who may edit asks to store one file in the next 10 minutes, while uploads are on. The admin removes it afterwards |
| `invites` | Owners, and the person it is for, with the code | Owners. Using one removes it |
| `roles` | The team | Nobody yet |
| `settings/visitors` | Everyone | Owners |
| `settings/project` | The team | Owners |
| `settings/forms` | Everyone | Owners |
| `settings/rebuild` | Nobody | Owners. It only holds the time, and starts a build of the website |
| `settings/emails` | Owners | Owners. Who gets an email for each message, at most five, and whether login emails are in our own words. That only after an email really went out |
| `templates` | Owners | Owners. The words of those emails, as plain text with a maximum |
| `emails` | Only whether your own request worked | Nobody changes one. Everyone can ask for a new password while our own emails are on, at most 30 times an hour together. Who logged in can ask to confirm their own address, and owners can send an invitation or a test |
| `emailTurns` | Nobody. It holds a fingerprint of an address, for a day | Everyone, only together with a request in `emails`. Each person has three turns an hour for each kind of email |
| `settings/emailTest` | Nobody | Owners. It only holds the time and their own id, and sends a test to themselves |
| `plugins` | Owners. Only whether a plug-in works | Only the plug-in |
| `usage` | Nobody. It counts what a plug-in did | Only the plug-in |
| `messages` | Owners and editors. Not the sender | Everyone can add one, while forms are open. Owners and editors mark them as read and delete them |
| `visitors` | Owners, and you your own record | Owners. They only add one to refuse someone who just removed themselves. You only your own name, and you can remove yourself unless you are blocked |
| `blocked` | Owners. It holds email addresses of visitors without access | Owners |
| `drafts` | The team | Who may edit that type. Owners delete for good, and then the id never works again |
| `purged` | The team. Only the ids of what was deleted for good | Owners, together with deleting it |
| `published` | Who has the audience, and the team | Who may publish that type, and only the saved draft |
| `versions` | The team | Nobody. Publishing adds one. Owners delete them, only after the item itself is deleted for good |
| `turns` | Who may publish that type | Who may publish that type. It only holds the time, so two people can't publish the same address at once |
| `orders` | Everyone. It only holds ids | Who may publish that type |
| `media` | The team. It is what we know about each file, such as its description | Who asked to store that file adds, while uploads are on. Who may edit changes only the words. Owners delete |
| `media/{audience}` in Storage | Who has the audience, and the team. Only the team can list | Who asked for it in `team` adds, while uploads are still on. Nobody replaces. Owners delete |

`access.test.ts` tries every one of these as every kind of person, from a stranger to an owner.

## What someone could try

### 1. Get on the team, or become owner

With an ordinary login, a stolen invitation, or from editor to owner.

What stops it: a login opens nothing. An invitation is for one confirmed email address, works once and for at most 7 days. Nobody changes their own role. Managing people isn't a right that a role can have.

The first owner has nobody to invite them. `npm run setup` makes that one, with the developer's access to the Firebase project. The place on the team gets an id that nobody can guess or choose, and only then a login with that id. Was there already a login with that address? Then it stops, because a stranger may have made it. Nobody knows the first password: the owner chooses one with a link in their own mailbox.

- `scripts/setup/test/setup.test.ts`: setup: a login that a stranger made first never becomes the owner
- `examples/test-starter/owner.test.ts`: setup: the owner chooses a password from the email, and then really is the owner
- `examples/test-starter/owner.test.ts`: setup: what stopped halfway is finished with the same id, and a stranger with that address is refused
- `firebase/test/people.test.ts`: nobody joins the team without an invitation
- `firebase/test/people.test.ts`: an invitation only works as it was written
- `firebase/test/people.test.ts`: an invitation works once, whatever the capitals in the address
- `firebase/test/people.test.ts`: nobody raises their own role
- `firebase/test/people.test.ts`: only owners manage the team, whatever rights a custom role has
- `firebase/test/team.test.ts`: someone who is removed can not come back with a link that is still open
- `firebase/test-plugins/own-emails.test.ts`: own emails: an invitation only from who is an owner now, and only to who it is for

### 2. Read what isn't meant for you

Members' pages and photos, unfinished work, old versions or the list of visitors.

What stops it: every read is checked against the audience of the item. Drafts, the history and the list of files are for the team. The website is made without a login, so it can't put a members' page in its HTML. A page for members comes with the login of the visitor who asks, and nothing on the way keeps it. Whoever loses access doesn't get the next page. Signing up is closed until an owner opens it, and a blocked address can't sign up again, also when someone removes themselves while an owner decides. Putting back an old version never makes anything public, also not right after publishing. Anyone can read a whole published item, so the text of a language that is left out, or not ready, stays in the draft. A field that points to other items holds only their type and id, and the website asks for each of them as this visitor, so what they may not see is left out.

- `firebase/test/content.test.ts`: everyone sees exactly what is meant for them
- `firebase/test/content.test.ts`: visitors never see drafts or the history
- `firebase/test/media.test.ts`: photos follow the audience of the page
- `firebase/test/website.test.ts`: pages for members stay out, whatever the address
- `firebase/test/website.test.ts`: members read what is for members, and nobody else does
- `firebase/test/website.test.ts`: related: only what this visitor may see, in this language, in the order of the editor
- `firebase/test/website.test.ts`: files for members
- `firebase/test/people.test.ts`: visitors: an owner approves them, and nobody lets themselves in
- `firebase/test/people.test.ts`: visitors: signing up again does not undo a block
- `firebase/test/visitors.test.ts`: between many requests, the one who waits longest comes first and everyone can be reached
- `firebase/test/visitors.test.ts`: removing yourself does not get you past an owner who refuses you
- `packages/core/test/languages.test.ts`: publishing: what visitors can not see in a language is never on the website
- `firebase/test/admin.test.ts`: a language that is left out takes its texts off the website
- `firebase/test/admin.test.ts`: texts of a left-out language never go on the website, also when a draft still has them
- `firebase/test/visitors.test.ts`: an old text that was for members never becomes public by itself
- `firebase/test/visitors.test.ts`: a page that became members-only does not become public again with one click
- `examples/test-next/next.test.ts`: a page that becomes members-only is gone after publishing, and its photo is for members too
- `examples/test-next/next.test.ts`: what is for members is nowhere for someone without a login
- `examples/test-next/next.test.ts`: a member logs in, sees what is for members, and logs out
- `examples/test-next/next.test.ts`: another member in the same browser never sees what was loaded for the one before
- `examples/test-next/next.test.ts`: access ends at once, and a login for the admin never stays on the website
- `examples/test-next/next.test.ts`: visitors search with the keyboard, in their own language, and never find what is not public
- `firebase/test/admin.test.ts`: an old version of a page does not change who may see it

On purpose: the whole team can read all drafts.

What stays: a script on your website can read what the visitor who is logged in can read. That is why the website refuses logins of the team. A public page that becomes members-only is still there for a few seconds, and someone may have kept a copy. Someone with a second email address can sign up again, so with open sign-up "for members" only means "after signing up". With many addresses someone can also send many requests. The one who waits longest comes first, an owner can go through all of them or look for an address, and can close sign-up.

Also, to show a members' photo in the admin, Firebase makes a link that works for everyone who has it. The admin never stores that link. [The security rules](security-rules.md#what-the-rules-dont-protect-against) say how to break one that got out.

### 3. Change the website without the right, or without a trace

Publish outside your part of the website, take the place of another page, publish something nobody saved, or rewrite the history.

What stops it: only the saved draft can be published, together with a copy in the history that has your name. Nobody can change that copy, and it stays as long as the item exists. What an owner deletes for good never comes back under the same id. The admin checks the newest draft and all its addresses again while it publishes, also the old ones, and not only on the screen.

- `firebase/test/content.test.ts`: only the saved draft can go on the website
- `firebase/test/content.test.ts`: every language can be published on its own, and only as it was saved
- `firebase/test/website.test.ts`: an item never gets the address of another type, now or from before
- `firebase/test/content.test.ts`: the history is complete, honest and can not be changed
- `firebase/test/content.test.ts`: later: an editor of one type can not take over another page
- `firebase/test/content.test.ts`: nobody puts something in the place of another page
- `firebase/test/content.test.ts`: the bin: off the website first, and only an owner deletes for good
- `firebase/test/uploads.test.ts`: the bin: what stopped halfway is finished later, and putting something back keeps its history
- `firebase/test/admin.test.ts`: what was deleted for good stays away, also when someone still had it open
- `firebase/test/admin.test.ts`: a draft with mistakes is not published, also when the screen missed it
- `firebase/test/admin.test.ts`: something that was off the website does not come back with an older text
- `firebase/test/admin.test.ts`: an address that is used already is not published, also when the screen missed it
- `firebase/test/admin.test.ts`: two people publish the same address at the same moment: only one gets it
- `firebase/test/admin.test.ts`: back on the website after it was taken off: an old address that someone else has now stays theirs

What stays: an editor whose login is stolen can publish what that editor can publish. The history shows what changed, and one click puts the old version back. The rules can't search, so someone who goes around the admin can publish an address that is in use already.

### 4. Run a script, or break a page, with strange content

Through a field, a link, a photo or a file. In the browser of a visitor or an editor.

What stops it: content is never HTML. `parseItem` only lets known kinds of values, links and addresses through, and limits how long they can be. Uploads are photos and PDF, and the kind fits the name. Before an owner deletes a photo, the admin looks for it in the pages themselves, and not in the list that each page has. In the admin, the headers also refuse scripts from anywhere else.

- `packages/core/test/content.test.ts`: links: only ordinary links are allowed
- `packages/core/test/content.test.ts`: rich text: bad content is dropped and the rest stays
- `packages/core/test/content.test.ts`: fields: no stored value can stop or freeze a website
- `packages/core/test/ready-made.test.ts`: structured data: nothing for members, nothing without a description of the type, and no way out of the script
- `packages/core/test/threat-model.test.ts`: content never becomes HTML
- `firebase/test/media.test.ts`: only photos and PDF, of a normal size, with an unguessable name
- `firebase/test/uploads.test.ts`: what a page says about its own files is never believed

What stays: the rules can't look inside a file. So someone with the login of an editor can go around the admin, and store a photo that is small to download and huge to show. And a website that doesn't use `parseItem` has no protection. With `packages/website` or `packages/next` you can't forget it, because they only give checked content. Without them, [the instructions for AI tools](ai-instructions-for-websites.md) say it, and nothing enforces it.

### 5. Trick an editor, or listen in, from another website

Put the admin invisibly inside a page, send a false preview, or catch a draft on its way to the preview.

What stops it: the admin refuses to open inside another website or on the address of the website. Messages are only accepted from, and sent to, the one address in the config. With Next.js, only the admin can put the website in a frame. Both addresses need https, so nobody on the same network can read a draft on its way. What an editor sends for a preview is only used in the answer to that editor: the website doesn't store it, and it never gets into a page for someone else.

- `examples/test/admin.test.ts`: another website can not show the admin inside itself
- `examples/test/admin.test.ts`: preview, history and putting an old version back
- `examples/test-next/next.test.ts`: a review has no page of its own: the preview of the home page shows it, and only to the editor
- `packages/core/test/together.test.ts`: preview: takes along only what has no page of its own, and nothing for members
- `packages/core/test/content.test.ts`: config: drafts never go over an address without https
- `examples/test-next/next.test.ts`: only the admin can show the website inside itself, and only the admin can ask for a refresh

What stays: a website without Next.js has to send `frame-ancestors` itself.

### 6. Find out who has a login

What stops it: logging in gives the same answer for a wrong password, an unknown address and a login that is switched off. Firebase does the same when [email enumeration protection](hosting-the-admin.md#settings-in-firebase) is on.

- `examples/test/admin.test.ts`: a stranger stays outside
- `examples/test-next/next.test.ts`: a forgotten password: the same answer whether someone has an account or not
- `firebase/test-plugins/own-emails.test.ts`: own emails: a stranger learns nothing, and nobody else gets an email

What stays: Firebase tells anyone who makes a login that an address is already in use. No message of ours can hide that.

### 7. Cause costs, or use up the free limit

By reading public content again and again.

Or by storing many files, with the login of an editor.

Nothing stops this completely. Files can only be stored while an owner has uploads on. On the free plan nobody gets a bill, and Next.js keeps showing the pages it remembers. On the paid plan there is no maximum. [What a website can cost](costs.md) says how to limit it, and why we don't use App Check or switch off billing automatically.

- `firebase/test/media.test.ts`: storing a file only works after asking for exactly that file, while uploads are on
- `firebase/test/media.test.ts`: switching uploads off also stops what was asked for before
- `examples/test-next/next.test.ts`: the website stays online when Firestore refuses, also right after a refresh

### 8. Come in through the Firebase project or a package

Someone with access to the Firebase project goes around every rule. So does a service account key. A package that turns bad runs in the admin, with the login of an editor.

What limits it: [the manual](set-up.md#8-hand-it-over) has you check who is in the project and switch on 2-step verification. Lampion has no service account key. The keys of [plug-ins](plug-ins.md#keys) are in Google's Secret Manager, which everyone in the project can open. Packages have fixed versions, updates wait a week, and CodeQL reads every change.

[`npm run setup`](set-up.md#2-set-up-firebase) works with the Google login of the developer, and that login can change all their projects. So it makes no key, never shows or stores the login or a password, and ignores other logins on the computer. Before it changes something, it says what, with which account and in which project. It makes the database closed, and checks that the rules are in before it switches on logging in. Rules of another app, or rules that someone changed, stop it.

- `scripts/setup/test/setup.test.ts`: setup: from nothing to a project that is ready, and a second time changes nothing
- `scripts/setup/test/setup.test.ts`: setup: the database is closed until the rules are in, and the owner comes last
- `scripts/setup/test/setup.test.ts`: setup: no password or token is ever shown, and the long-lived one only goes to the login of Google
- `scripts/setup/test/setup.test.ts`: setup: never touches a paid plan, and only asks Google for what it says
- `scripts/setup/test/setup.test.ts`: setup: stays away from a project that something else uses
- `scripts/setup/test/setup.test.ts`: setup: never puts in rules that were changed

What stays: the login stays on the computer until someone logs out, as with any use of Firebase's command line. A program there, or an AI assistant that gets a wrong idea, can use it too. The manual says how to log out.

The admin reads [one file about new versions](updating.md#what-the-admin-asks-and-what-it-tells) from docs.lampion.dev. Who gets hold of that website can show a false notice, or hide a real one. They can't add words or a link, and nothing is installed by itself: a developer does that.

A release is made on GitHub, by a job that runs no packages. It only starts after all tests on `main`, and the code only gets there through a pull request. Who gets a release, and who hears about one, both only trust a tag on code that was on `main` itself and says it is that version.

- `scripts/test/releases.test.ts`: releases: developers and owners only get what is released
- `packages/core/test/content.test.ts`: structure: core has no dependencies and only imports its own files
- `packages/admin/test/updates.test.ts`: updates: a strange file is the same as no file, and nothing in it is ever shown
- `packages/admin/test/updates.test.ts`: updates: the admin sends nothing along, and asks once a day
- `packages/admin/test/updates.test.ts`: updates: the headers of the admin allow this one file, and not the rest of that website

### 9. Flood or misuse a form

Forms are the only place where a stranger can write. Someone could fill the database, read what others sent, or put a script in a message.

What stops it: sending is closed until an owner opens it. At most 30 messages an hour fit, for the whole website, and each has a maximum size. The sender can't read, change or delete a message. The admin reads one with `readMessage`, and shows it as plain text.

- `firebase/test/messages.test.ts`: a stranger can send a message, and never read, change or delete one
- `firebase/test/messages.test.ts`: a message has a fixed shape and size
- `firebase/test/messages.test.ts`: a flood stops at the maximum, also when it comes in one go
- `firebase/test/messages.test.ts`: nobody can send while forms are off, or were never switched on

With [the plug-in for emails](plug-ins.md#an-email-for-each-message), a message also goes to people on the team. It is plain text there too. Nothing that a stranger typed gets in the subject or the sender, only a plain email address becomes the address to answer, and the email warns about links. After 10 messages in an hour or 30 in a day, no more emails go out.

- `firebase/test-plugins/email.test.ts`: email: nothing that a stranger typed gets in the subject, the sender or the address to answer
- `firebase/test-plugins/email.test.ts`: email: a flood of messages stops, and the last email says so
- `firebase/test-plugins/email.test.ts`: email: a message goes to who was chosen and is still on the team

What stays: whoever fills the 30 places of an hour keeps real visitors out until the next one. The rules can't tell people apart. And old messages are only deleted when an owner or editor opens the admin. See [Forms](forms.md#spam-and-floods).

### 10. Get a key, or misuse a plug-in

[A plug-in](plug-ins.md) has a key, and can do everything in the database. Someone could look for the key, start hundreds of builds, have it send the key somewhere else, or send emails to others in the name of the website.

What stops it: the key is never in the code, the database, the admin or the log. A plug-in can't be called from the internet. Only publishing or an owner starts a build, and publishing a lot in a row is one build. It only sends to the address of the service in the config, and doesn't follow when that sends it on. Emails only go to the address that someone on the team logs in with, and the plug-in looks up who is on the team right then.

[Login emails in our own words](plug-ins.md#login-emails-and-invitations-in-your-own-words) are different: a stranger can ask for one. So the request only has an address, a language and a page to go back to. The email only goes to the address of a login that exists, Firebase makes the link, and the page has to be on the website or the admin. What was asked is deleted right away. The words come from an owner, and never become HTML. When the service fails or a limit is reached, Firebase's standard emails take over. The rules count how many one person gets. So whoever asks for a fourth hears that right away, and Firebase sends its own: nobody can keep others from a new password this way.

- `firebase/test/plugins.test.ts`: only an owner can ask to build the website again, and only that
- `firebase/test/plugins.test.ts`: only a plug-in says whether it works, and only owners read it
- `firebase/test-plugins/rebuild.test.ts`: rebuild: a few changes in a row are one build
- `firebase/test-plugins/rebuild.test.ts`: rebuild: a secret that is not a build address is never called
- `firebase/test/plugins.test.ts`: an owner asks for a test email to themselves, and chooses at most five people for messages
- `firebase/test-plugins/email.test.ts`: email: a test only goes to the owner who asks, and not too often
- `firebase/test-plugins/email.test.ts`: email: every service gets the key in a header, and follows nobody
- `firebase/test-plugins/email.test.ts`: email: says what is wrong, without the key or an address
- `firebase/test/plugins.test.ts`: own emails: only after one really went out, and only an owner switches them on
- `firebase/test/plugins.test.ts`: own emails: anyone can ask for a new password, at most 30 an hour, and nobody can read it
- `firebase/test/plugins.test.ts`: own emails: a fourth request for one person is refused right away, whoever asks
- `firebase/test/plugins.test.ts`: own emails: who asks hears that there is no turn left, so Firebase can send its own
- `firebase/test/plugins.test.ts`: own emails: while they are broken or full, and when they are off, Firebase sends its own
- `firebase/test/plugins.test.ts`: own emails: someone confirms only their own address, and only owners invite
- `firebase/test/plugins.test.ts`: own emails: an owner writes the words, with a maximum and nothing else
- `firebase/test-plugins/own-emails.test.ts`: own emails: a new password, in the words of the website, only to the address of the login
- `firebase/test-plugins/own-emails.test.ts`: own emails: the button never leads to another website
- `firebase/test-plugins/own-emails.test.ts`: own emails: what the rules accepted goes out, and when a day is full Firebase takes over
- `packages/core/test/emails.test.ts`: emails: words from an owner never become HTML, and the button never another link
- `firebase/test-plugins/functions.test.ts`: plug-ins: no function can be called from the internet, and each has only its own secret

What stays: functions in one project share the same rights, so a mistake in one can reach the key of another. And an editor whose login is stolen can publish again and again, and use up the builds of your host.

## One layer, and how we keep it right

Without [plug-ins](plug-ins.md), Lampion has no server. So there is no second check behind the rules. That makes it cheap and simple, and it makes a mistake in the rules serious. So:

- Every path is tried by every kind of person, and a path that isn't in that test fails it.
- The roles in the rules and in the code are compared by a test, so they can't drift apart.
- A change in the rules needs a test that fails without it.
- What the test database can't prove is in [how the rules are tested](security-rules.md#how-they-are-tested), and has to be tried in a real project before the first release.

## Keep it up to date

1. **With every change**, answer the three questions in [the pull request template](../.github/pull_request_template.md).
2. **Regularly, and before every release**, do [the security review](security-review.md).

The first version of this page started from a threat model that Aikido made. We checked it against the code, and changed what wasn't right.
