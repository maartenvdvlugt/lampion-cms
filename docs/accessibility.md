# Accessibility

Lampion helps your client write for everyone, also for people who listen to a page or only use a keyboard. It doesn't make a whole website accessible by itself. Your design and code count just as much.

## What your client sees

- **A tip beside the field.** It waits until they leave the field, so nobody is corrected while they type.
- **The same tips on the check before publishing.** They never block publishing.
- **One screen for the whole website:** Accessibility, in the menu. It has no score, because a score would say more than we know.

| Tip | Why |
| --- | --- |
| A photo has no description, or only the name of the file | People who can't see the photo hear this text instead |
| A small heading comes before the first heading, or a line in bold looks like a heading | People who listen to a page jump from heading to heading |
| A link says "click here" or "read more", shows a long address, or has no words | Some people hear only a list of the links |
| A text is all in capitals, or a paragraph has more than 100 words | Harder to read, for example with dyslexia |
| A text isn't translated | Visitors see it in another language |

Lampion knows "click here" in English, Dutch, German, French and Spanish. In other languages this one tip doesn't appear. Languages that visitors can't see yet get no tips.

The rules are in `packages/admin/src/tips.ts`. They only look at the content, and need no extra service.

**Reading from the database.** The admin has the fixed pages already. The items of a list are read when someone opens the screen: once until the admin is opened again, and 100 at a time. The number in the menu counts what has been checked so far.

## What you check yourself

No tips doesn't mean that a website is accessible, or that it follows the law. Look at these in your design and code:

- Enough contrast between text and background.
- Everything works with only a keyboard, and you can see where you are.
- One `h1` on a page. Lampion's long texts start at `h2`.
- Every photo gets the `alt` that Lampion gives you. It is empty when a photo only decorates the page.
- A text that isn't translated has the right `lang`. Each item lists those texts in `untranslated`. See [Languages](languages.md).
- Nothing is cut off at 200% zoom, or on a screen that is 320 pixels wide.

Automatic checks find only some of the problems. Our tests run `axe-core` on every screen of the admin and on the example websites. They also go through the admin with the keyboard, on a small screen and at 200% zoom.

## Try the admin by hand

Tests can't tell how it feels with a real screen reader or a real phone. Try these before a release. It takes about half an hour.

**With VoiceOver on an iPhone** (Settings → Accessibility → VoiceOver) **or TalkBack on Android**

1. Log in, open a page and change its heading. Do you hear the name of each field, and "Saved"?
2. Type a heading in capitals and go to the next field. Do you hear the tip once?
3. Open a long text. Make a word bold, add a link and add a photo. Do you hear which buttons are on?
4. Check and publish. Do you hear that it is published?

**With a screen reader on a computer** (VoiceOver on a Mac: Command + F5, or NVDA on Windows, which is free)

1. Open Accessibility and jump from heading to heading. Is it clear which tip belongs to which page?
2. Move a bike up in the list "Bikes for sale". Do you hear its new place?
3. Open a dialog, such as the one that deletes a photo. Press Escape. Are you back at the button?

**On a phone, without a screen reader**

1. Write a post with one hand. Does the keyboard cover the field or the buttons?
2. Make the letters of the phone much larger. Can you still read and press everything?
3. Turn the phone on its side while you type a long text. Is there enough room left?

**With only a keyboard**

1. Translate a page and publish it. Can you always see where you are?
