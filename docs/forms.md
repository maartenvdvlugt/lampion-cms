# Forms

A contact form works on Firebase's free plan. The visitor's browser stores the message straight in your database, and only your team can read it. There is no server in between.

Owners and editors read messages in the admin, under **Messages**. A red number says how many are new.

## Describe the form

```ts
// lampion.config.ts
forms: {
  contact: {
    label: 'Contact form',          // what it is called in the admin
    fields: {
      name: field.text({ label: 'Your name', required: true }),
      email: field.email({ label: 'Your email address', required: true }),
      message: field.longText({ label: 'Your message', required: true }),
    },
    button: 'Send',
    sent: 'Thank you. We answer within two days.',
    failed: 'Your message wasn’t sent. Try again later, or call 020 555 0142.',
  },
},
```

- **Fields**: `text`, `longText`, `email`, `phone`, `number`, `yesNo`, `date`, `dateTime`, `choice` and `choices`. Visitors can't send photos or files.
- **Ask only what you need.** Everything you get about a person is something you have to look after. Say in your privacy notice what you ask, why, and how long you keep it.
- **`failed` needs another way to reach you**, such as a phone number. Visitors see it when there is no connection, when forms are off, and when someone floods your form.
- **A `yesNo` field with `required` has to be ticked**, such as "I agree".
- **A question with several answers** is `field.choices({ label: 'What do you need?', options: { … } })`. Visitors see a checkbox for each. With `required`, they tick at least one.
- **Names that browsers know** are filled in for the visitor: `name`, `firstName`, `lastName`, `company`, `street`, `postalCode` and `city`, and every email and phone field.
- **Length**: a text is at most 200 characters and a long text 4,000, unless you set `maxLength`. A whole form can have 8,000.

### A longer form

Two options make a longer form easier. Both go by the name of a field:

```ts
// The heading goes above this field. The fields below it belong together.
headings: { name: 'About you', date: 'Your party' },
examples: { guests: '40', message: 'We have two vegetarians' },
```

- **A heading** is read out with its fields by a screen reader, because it is the `<legend>` of a `<fieldset>`.
- **An example** is inside the empty field, and goes away when someone types. So never put there what people need to know. That goes in the `label`, which always stays, or in `hint`. It works for a text, long text, email address, phone number and number.

### In more languages

Each language of the website needs its own texts. The build stops and says what is missing, also for `headings` and `examples`. A region such as `nl-BE` uses the texts of `nl`.

```ts
translations: {
  nl: {
    fields: { name: { label: 'Je naam' }, email: { label: 'Je e-mailadres' }, message: { label: 'Je bericht' } },
    button: 'Versturen',
    sent: 'Bedankt. We antwoorden binnen twee dagen.',
    failed: 'Je bericht is niet verstuurd. Bel 020 555 0142.',
  },
},
```

The browser explains a mistake, such as an empty field, in the visitor's own language.

## Switch it on

Nobody can send anything until an owner opens the forms: in the admin, **Settings**, **Visitors can send messages**. The same box closes every form at once.

**Keep messages** is for how long: 30, 90 or 365 days, or always. There is no server that can delete them on time, so it happens when an owner or editor opens the admin. If nobody does, they stay longer. Say in your privacy notice what you chose.

## Put it on the website

With Next.js:

```tsx
import { Form } from '@lampion-cms/next/form';

<Form {...lampion.form('contact', item.language)} className="form" />
```

Without a framework, `groupsOf(formIn(config, 'contact', language))` says what to draw, and `sendMessage` sends it. [The example](../examples/no-framework/form.ts) is one small file.

Does your website send a `Content-Security-Policy`? Then `https://firestore.googleapis.com` has to be in `connect-src`.

The form needs JavaScript. Without it, visitors see the text of `failed`.

## Spam and floods

A form is the one place where strangers can write in your database, also without your website. This is what stops them, and what doesn't:

| | On the free plan | What it can't stop |
| --- | --- | --- |
| Reading messages | Only owners and editors can | |
| Filling the database | At most 30 messages an hour, and 20,000 characters each. Firebase itself checks it | |
| Simple robots | The form only works with JavaScript, and has a field that people don't see | A robot that is made for Lampion |
| A flood | It stops at 30. You can close the forms at any time | For the rest of that hour, real visitors can't send either. They see `failed` |
| Spam from a person | Nothing. Delete it, also many at once with **Select** | |
| Harmful text | Everything is shown as plain text. A link that a visitor types can't be clicked | A message that asks you to do something unwise |

**30 an hour is for the whole website.** A shop that gets more real messages than that needs a server function.

**Costs.** A message is one write and one read, and the free plan has 20,000 writes and 50,000 reads a day. Someone who keeps trying can use up reads, but they can do that with your public pages too.

### Why not App Check or a CAPTCHA?

Firebase has [App Check](https://firebase.google.com/docs/app-check), which lets a robot test such as reCAPTCHA decide who may use the database. Lampion doesn't use it, for three reasons:

- It is on or off for the whole database. Once on, Firebase refuses everyone without it, and that includes a website that reads your pages on a server, such as one with Next.js.
- reCAPTCHA sends information about your visitors to Google, so it belongs in your privacy notice and maybe needs consent.
- It stops some abuse, and not all of it. Firebase says so itself.

A server function could ask for App Check only for forms, limit each visitor, and look at the text. That needs the paid Blaze plan, and then each attempt of a robot can cost money too. It isn't part of Lampion now.

## An email for each message

That needs Firebase's paid plan and an email service. The [plug-in for emails](plug-ins.md#send-emails) then sends each message to people on the team.

Do you build something yourself with messages, on a server? Read them with `readMessage(config, data)`. Everything in it was typed by a stranger. Put it in an email as plain text, and never in a header such as the subject or the sender.

## How it is stored

| Name in `messages` | What |
| --- | --- |
| The id | The hour and a number from 00 to 29, such as `499673-07`. A new message can't use an id that exists, and that is what limits how many there are |
| `form`, `language` | Which form, and in which language |
| `fields` | What was filled in, as one JSON text. So the rules can check how long it is |
| `createdAt` | The time at Firebase |
| `read` | Whether someone on the team opened it |

Whether forms are open is in `settings/forms`: `{ "open": true, "keepDays": 90 }`. With `keepDays: null` they are kept always.

Nothing else is stored about the visitor: no IP address, and no page they came from. Firebase sees their IP address, as with every visit.
