# The security review

A way to look for mistakes that the tests don't know yet. Anyone can do it, and so can an AI tool: say "Do the security review in docs/security-review.md".

There are two kinds:

- **Regular:** everything that changed since the last one in [the list below](#done-so-far), and the whole of two areas that were longest ago.
- **Before a release:** all areas, for all code.

## How

1. Read [the threat model](threat-model.md) and [the security rules](security-rules.md). See what changed: `git log --stat <last commit>..main`.
2. Go through the areas. Answer each question **from the code**, with a file and a line. "There is a test for it" isn't an answer until you read that test.
3. Found something? Prove it with a test or a request that works and shouldn't. If you can't prove it, say so.
4. Look for the same mistake in other places. It is seldom alone.
5. Fix it, with a test that fails without the fix. If that can't be done the same day, [report it privately](../SECURITY.md). Never put an open problem in an issue, a pull request or these pages, because this repository is public.
6. Update the threat model, and add a question here when none of these would have found it. Add a line to the list below.

Also write down what you looked at and found in order, and what you couldn't check. "Nothing found" says little without it.

## The areas

### A. Who may do what

- For each `allow` in both rules files: who passes that shouldn't? Try a login without a list, someone who was just removed, a blocked visitor, a pass that ended, and a role with odd rights.
- What can be set at creation that can't be changed later, or the other way round?
- Which field does a rule trust that the writer fills in? Can the id, the type and what it says about itself contradict each other?
- Two steps that check each other: what if both happen at the same moment, or one batch does both?
- Does each refusal in `access.test.ts` fail for the right reason? The same request has to work for the right person.

### B. Time travel

- Everything that brings something back: the history, undo, the bin, a translation, an old address, an old invitation. Does **who may see it** come from now, and not from then?
- Was it off the website, or removed, in between? Then bringing it back must not happen silently.
- Is a screen still open, or without a connection, while someone else deletes or takes off what it shows? What does its next save do?

### C. What only the screen checks

- For each button that is hidden or disabled, and each check before a button: is it checked again at the moment of writing, on the newest data?
- For each setting that switches something off: do the rules refuse it then too, or does only the button disappear?
- What if someone else changed it after the screen was drawn? What if someone calls the function in `store.ts` or `team.ts` without the screen?
- For what the rules can't check: does [what the rules don't protect against](security-rules.md#what-the-rules-dont-protect-against) say so?

### D. Strange and huge values

- For each function that reads stored content, a message or an address: give it an object instead of a text, a list of 100,000, a text of 1 MB, the same id a thousand times, `__proto__`.
- Look for `String(value)`, `push(...list)`, a loop inside a loop, and a regular expression with a repeat inside a repeat. Each of those can stop or freeze a page.
- Is there a limit on everything that someone can store? Count and length.

### E. Files

- Do the name, the kind that Firebase tells the browser, and the size each have a check in `storage.rules`? Do they have to fit each other?
- Can a file be replaced, or opened by someone without the audience of its page? What if the page changes its audience?

### F. What an answer gives away

- For each message to someone without a login, or without the right: is it the same whether the person, page or invitation exists, is switched off, or never was? Look at the text, the status and the time it takes.
- Do errors, the HTML, the sitemap or the search show a name, an email address or a page for members?
- Anyone can read a whole published item, and not only what a page shows. Is there something in it that no page shows?

### G. Other websites

- Can another website put the admin in a frame? Look at the headers **and** at what happens without them.
- Does the admin stay off the address of the website?
- For each message between windows: are the address and the window checked, in both directions?
- Do the headers in `examples/bike-shop/admin/firebase.json`, which a new website gets too, still name only what is needed?

### H. From content to the page

- Follow one text, link, photo and file from Firestore to the HTML, in `packages/next` and in `examples/no-framework`. Does each go through `parseItem`, `safeLink` or `safeImageAddress`?
- Is there a new place where text becomes HTML, CSS, a script or an address?

### I. What a stranger can ask for

- List everything that works without a login: addresses, `/lampion/refresh`, `/lampion/search`, the preview function, forms, signing up. What does each cost, and how often can it be called?
- Can it be used to send email to someone else, or to fill the database?

### J. What we didn't write

- `npm audit`, and the open alerts on GitHub. Is the package in the built admin or website, or only in our tools?
- Is there a new package, or a new script that runs while installing?
- The workflows in `.github`: do they have more rights than they need? Can a pull request from a stranger reach a secret?
- Is there a key or a password in the code or in the history of git?

### K. What we tell people

- Follow [the manual](set-up.md) as a beginner. Is there a moment when the website is open to everyone? What if they skip a step?
- Do `AGENTS.md` and [the instructions for websites](ai-instructions-for-websites.md) still say how it works?

## Done so far

| Date | Up to | What | Result |
| --- | --- | --- | --- |
| 2027-01-01 | `dbe3402` | Scan by Aikido, all code | 6 findings in areas B, C, D, E, F and G, fixed in #12 |
| 2027-01-01 | `d747647` | The threat model of Aikido against the code. Not a full review | Every kind of person is now tried on every path |
| 2027-01-01 | `238b366` | Areas A, B, C and E again: access, publishing and uploads | Three checks added to the admin. No change in the rules |
| 2027-01-01 | `8b72571` | The details of Aikido's findings on access, publishing and uploads | Roles work by type, and ids can't clash. Two new questions above |
| 2027-01-01 | `c413562` | Second scan by Aikido, all code, now with plug-ins, visitors and releases | 19 smaller findings. 16 fixed in #43, #44 and #45. The rest isn't ours to fix, or was no problem after all |
| 2027-01-01 | `7c921a7` | Aikido's answer to those 16 fixes | 5 needed more: uploads, old addresses, left-out languages, password emails and requests from visitors. Done in #46 |
