# The security rules

Anyone can talk to a Firebase database directly, without your website or the admin. So the only thing that decides what someone can do is the security rules. Firebase checks them for every read and every write.

They are in [`firestore.rules`](../firebase/firestore.rules) for the database and [`storage.rules`](../firebase/storage.rules) for photos and files. They are the same for every website. **Don't change them for your website.**

Everything is closed, unless a rule opens it.

## Who can do what

| | Everyone | Visitor with a pass | Editor | Owner |
| --- | --- | --- | --- | --- |
| Read public pages and photos | Yes | Yes | Yes | Yes |
| Read pages and photos for members | | Yes | Yes | Yes |
| Read drafts, the history and the list of files | | | Yes | Yes |
| Write, publish, take off, move to the bin | | | Yes | Yes |
| Send a message, when forms are open | Yes | Yes | Yes | Yes |
| Read and delete messages | | | Yes | Yes |
| Delete pages, versions and files for good | | | | Yes |
| Approve and block visitors | | | | Yes |
| Invite, change and remove people | | | | Yes |
| Change settings | | | | Yes |

## The ideas behind them

**A login alone opens nothing.** Anyone can make a login, because visitors can. You only get access when you are on one of two lists: `team` for the admin, or `visitors` for protected pages. Being on one never gives you anything from the other.

**Rules ask for a right, not a role.** They ask "may this person publish in News?", not "is this an editor?". One function, `rightsOf`, turns a role into rights. New roles can be added later without changing the other rules. Until then, nobody can create one.

**The whole team can read all drafts.** Also those of a type that someone may not edit. A role limits what you can change, not what you can read.

**Managing people is not a right.** Only an owner can do it. Otherwise, someone with a custom role could use it to make themselves owner.

**What you see depends on the audience.** Each item has one: `public` or `members`. A visitor has a pass for each audience they may see. A pass can have an end date, for paid members later.

## The moments that matter

### Joining the team

The only way in is an invitation. It works once, for at most 7 days, and only for someone with that confirmed email address. You get the role in the invitation and nothing else.

An owner makes the invitation in the admin, and sends the link themselves. So it works without a server and on Firebase's free plan. Two things are needed to use it: the code in the link, which can't be guessed, and the email address it was made for. A link that ends up with someone else is useless to them. Only the person with that confirmed address can look at the invitation, and only with the code.

The first owner has no one to invite them. The developer adds the first owner, with [`npm run setup`](set-up.md#2-set-up-firebase) or [by hand](firebase-by-hand.md#3-make-the-first-owner). Both need access to the Firebase project. If the first person to sign up became owner, a stranger could get there first.

### One owner always remains

Nobody can change their own role or remove themselves. Two owners could still remove each other at the same moment. So an owner who changes the team also has to write the time in their own record, in the same step. Then the second removal fails, because that record is gone.

### Publishing

Only the saved draft can go on the website, exactly as it is. In the same step, a copy with the name of the person goes into the history. Without that copy, publishing is refused. Nobody can change the history, and only owners can delete from it. Putting an old version back works the same way: it becomes the draft, and then it is published.

Each language can go on the website on its own. A language is then either the one in the draft, or the one that was on the website already. It only leaves the website when it is gone from the draft too. When only a translation is published, the draft must still have the same audience, so a text for members can't become public that way.

A role can later be limited to one type, such as News. The rules look at the type, which never changes, and not at the section: they can't see the config, so they don't know which section is right. A fixed page has the name of its type as id, and nothing else can get that id. So an editor for News can't take the place of the Contact page, also not before that page was ever saved.

### Saving

Every save says which version it changes. If someone else saved in the meantime, the save is refused, and the admin can show what changed.

### Signing up as a visitor

Sign-up is closed until an owner switches it on. Then a new visitor sees nothing extra until an owner approves them. An owner can also choose open sign-up. Anyone with a confirmed email address then gets in at once, so "for members" only means "after signing up".

A visitor can't change anything about their own access. They choose their name, and the rest is decided here.

Visitors can delete their own record, unless they are blocked. But anyone can delete their login at Firebase, sign up again and look like someone new. So an owner who blocks someone also puts the email address in `blocked`, in the same step, and the rules refuse a new record for that address. Only owners can read that list. A blocked person who wants their data removed has to ask the owner. When the owner deletes them, the block ends too.

Someone with a second email address can always sign up again. That is why an owner approves new visitors, unless they choose open sign-up.

### Messages from a form

The only place where strangers can write. They can add a message, and never read, change or delete one, not even their own. Sending is closed until an owner opens it, and the same switch closes it again.

The rules limit how many there are, without a server. The id of a message has to be the current hour and a number below 30, and an id works once. So at most 30 an hour fit, for the whole website and whoever sends them. What was filled in is one text of at most 20,000 characters, so the rules can check its size.

Reading messages is a right of its own, because they hold personal data. Owners and editors have it. [Forms](forms.md#spam-and-floods) says what this doesn't stop.

### Photos and files

Only JPEG, PNG, WebP, AVIF, GIF and PDF files of at most 5 MB, and the kind has to fit the name: a `.jpg` can't say that it is a PDF. SVG files can contain scripts, so they are refused. The admin makes photos smaller before it stores them, which also removes hidden information such as the place where a photo was taken. A GIF or PDF is stored as it is, and the admin checks that a PDF really starts like one. A photo is never replaced: a changed photo is a new file. Visitors can open a photo when they know its address, but they can't list them, because some belong to pages that aren't published yet.

What we know about a file, such as its description, is in `media` in the database. Only the team can read that. An editor can change the words, and only an owner can delete a file. The admin first checks that no page uses it. The rules can't check that.

Uploading is off until an owner switches it on in Settings. That switch is for the admin: it isn't a lock. Without the Blaze plan, Firebase has no place to store files at all.

## What the rules don't protect against

- **People with access to the Firebase project.** They can do everything, whatever their role in Lampion. Check that list when you hand over a website.
- **Strange content.** The rules check the wrapper around an item and not what is in the fields or translations. That is why a website must [read content with `parseItem`](content-model.md#reading-content).
- **What is really in a file.** Firebase only knows what the uploader says it is. Because it is always sent as a photo or PDF, a browser doesn't run it as a web page.
- **Publishing something that isn't finished.** The admin checks a draft right before it publishes, but the rules can't look inside the fields. Someone on the team who goes around the admin can publish a page with an empty heading, or with the address of another page. Their name is in the history.
- **The list of old addresses.** The rules don't check `slugs`. Someone on the team who goes around the admin can add an address there. It only works within the types they may publish, because a website looks for an address [within one type](languages.md).
- **Photo links with a token.** Firebase can make a link to a photo that works for everyone who has it, even for members' photos. The admin makes such a link to show a members' photo to someone on the team. It is never stored in the content. On your website, don't use `getDownloadURL` for protected photos. To break a link that got out, delete the photo, or revoke its token in the Firebase console.
- **Public photos of unpublished pages.** Someone who knows the address can open them. The names are too long to guess.
- **A login that someone else made with your email address.** Anyone can do that, but without the link and your mailbox it opens nothing. When you find that your address already has a login, choose a new password. That logs the other person out, which can take up to an hour. So do it before you accept the invitation.
- **Photos on a page that becomes members-only.** A photo that was uploaded while the page was public stays public for who knows its address. Upload it again.
- **A page that is open already.** When an owner switches off someone's access, the next page they ask for is refused. What is on their screen stays there.
- **Finding out who has an account.** Logging in and a forgotten password give the same answer for every address. Signing up doesn't: Firebase says that an address already has a login. Firebase also slows down someone who tries many.
- **Scripts on your website.** They can use the login of the visitor who is there, and read what that visitor can read. So [the website refuses logins of the team](nextjs.md#your-own-login-on-the-website). The rules can't do that.
- **Plug-ins.** They run on a server and go around these rules. The rules decide who can set them to work, and [the plug-in checks the rest itself](plug-ins.md#how-they-stay-safe).
- **The order of a list.** Everyone can read it. It only holds the ids of items, but that includes items that aren't public.
- **Spam.** A message that fits the limits is accepted, whatever it says. Someone can also fill the 30 places of an hour, and then real visitors have to wait. The rules can't tell people apart.
- **The name of a form.** The rules don't know which forms there are in the config. A message with a made-up form is shown as plain text.
- **High costs.** Public content can be read by anyone, as often as they like, and Firebase counts every read. A budget alert warns you, but doesn't stop it. See [What a website can cost](costs.md).

## How they are tested

`access.test.ts` has a table with every path and every kind of person. A new path that isn't in it fails the test. [The threat model](threat-model.md) says which tests belong to what someone could try.

`npm run test:rules` starts Firebase's own test database on your computer and tries to get around the rules. We also left out the conditions in the rules one at a time, to see if a test notices.

The test database isn't the real one. Before the first release, this has to be tested in a real Firebase project:

- sending a message from a website, and that the 31st in an hour is refused
- removing someone while they have the admin open. In the test database, a list that is already on their screen keeps updating, so the admin has to close itself
- two owners who remove each other at the same moment
- publishing a page while someone else moves it to the bin. Each step checks the other, but if both happen at the same moment, a page in the bin may still be on the website
- protected photos, which need permission for Storage to read the database
