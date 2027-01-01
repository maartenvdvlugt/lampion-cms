/**
 * Every word the admin shows, per language. Screens never hold texts of their own.
 *
 * To add a language, copy texts.nl.ts, translate it and add it to `TEXTS`. TypeScript says what
 * is missing. A text with something filled in is a function, so a translation can change the
 * order of the words. What the developer writes in lampion.config.ts isn't in here.
 */
import { DAYS, type Day, type ProblemCode } from '@lampion-cms/core';
import { plural } from './plurals.ts';
import { nl } from './texts.nl.ts';

const many = plural('en-GB');
const number = new Intl.NumberFormat('en-GB');

const en = {
  /** For dates, times, numbers and sorting. */
  locale: 'en-GB',
  direction: 'ltr' as 'ltr' | 'rtl',
  /** The language in its own words, for the list to choose from. */
  name: 'English',
  language: 'Language',

  loading: 'Loading…',
  slow: 'This takes long. Check your internet connection.',
  skip: 'Skip to content',
  newTab: '(opens in a new tab)',
  explain: (what: string) => `Explain: ${what}`,
  cancel: 'Cancel',

  /** Instead of the admin, when it isn't safe to open it. */
  closed: {
    framed: 'For your safety, this only works in its own window.',
    open: 'Open in its own window',
    sameAddress: 'The admin can’t run on the same address as the website. Give it its own, such as admin.example.com.',
  },

  logIn: {
    title: 'Log in',
    email: 'Email address',
    password: 'Password',
    forgot: 'Forgot your password?',
    newPassword: 'Choose a new password',
    send: 'Send me a link',
    back: 'Back to log in',
    sent: 'Check your email',
    sentTo: (email: string) => `If ${email} has a login, you’ll get an email with a link.`,
    noAccess: 'No access',
    noAccessFor: (email: string, website: string) =>
      `${email} can’t change the website of ${website}. Ask the owner for an invitation.`,
    problem: {
      offline: 'No connection. Check your internet and try again.',
      tooMany: 'Too many tries. Wait a few minutes, or choose a new password.',
      wrong: 'You can’t log in with this email address and password. Check both, or ask the owner of the website.',
      badEmail: 'This isn’t a complete email address.',
      other: 'Logging in didn’t work. Try again in a minute.',
    },
  },

  /** For someone who opens an invitation. */
  join: {
    title: (website: string) => `Join ${website}`,
    atLeast: (count: number) => `At least ${count} characters.`,
    next: 'Next',
    logIn: 'I already have a login',
    newLogin: 'I don’t have a login yet',
    hasLogin: 'This email address already has a login. Choose “I already have a login” below.',
    weak: 'Choose a longer password, with numbers or symbols.',
    failed: 'That didn’t work. Check your connection and try again.',
    confirm: 'Confirm your email address',
    openLink: (email: string) => `Open the link in the email we sent to ${email}. Then come back here.`,
    done: 'I opened the link',
    notYet: 'Your address isn’t confirmed yet. Look in your spam folder too.',
    again: 'Send the email again',
    sentAgain: 'Sent. It can take a minute.',
    tooMany: 'We just sent one. Wait a few minutes.',
    other: 'Use another email address',
    welcome: 'Welcome',
    as: (website: string, role: 'owner' | 'editor') => `You’re joining ${website} as ${role === 'owner' ? 'an owner' : 'an editor'}.`,
    name: 'Your name',
    start: 'Start',
    notValid: 'This invitation doesn’t work',
    notValidWhy: (email: string) => `It was used, is too old, or isn’t for ${email}. Ask the owner for a new one.`,
  },

  people: {
    title: 'People',
    team: 'Team',
    invite: 'Invite someone',
    make: 'Make invitation',
    may: 'Role',
    role: { owner: 'Owner', editor: 'Editor' },
    can: {
      editor: 'Can change and publish everything on the website.',
      owner: 'Can also invite and remove people, change settings and delete things for good.',
    },
    isMember: (name: string) => `${name} is already on the team.`,
    sendLink: (email: string) => `Send this invitation to ${email}`,
    works: (day: string) => `The link works once, until ${day}, and only for this email address.`,
    share: 'Share',
    email: 'Write an email',
    copy: 'Copy link',
    copied: 'Copied',
    link: 'Link to the invitation',
    subject: (website: string) => `Invitation for ${website}`,
    message: (website: string, link: string, day: string) =>
      `You can now help with the website of ${website}. Open this link before ${day}:\n\n${link}`,
    invited: 'Invited',
    until: (day: string) => `Until ${day}`,
    expired: 'Too old. Invite them again.',
    withdraw: (email: string) => `Withdraw the invitation for ${email}`,
    withdrawn: (email: string) => `The invitation for ${email} no longer works`,
    you: 'You',
    youWhy: 'You can’t remove yourself or change your own role. Another owner can. So there is always an owner left.',
    makeOwner: 'Make owner',
    makeEditor: 'Make editor',
    changeAsk: (name: string, role: 'owner' | 'editor') => `Make ${name} ${role === 'owner' ? 'an owner' : 'an editor'}?`,
    changed: (name: string, role: string) => `${name} is now: ${role}`,
    remove: 'Remove',
    removeWho: (name: string) => `Remove ${name}`,
    removeAsk: (name: string) => `Remove ${name}?`,
    removeWhat: 'They can’t use the admin any more. What they wrote stays. To let them back in, invite them again.',
    removed: (name: string) => `${name} no longer has access`,
    failed: 'That didn’t work. Someone may have changed this just now. Check your connection and try again.',
  },

  menu: {
    title: 'Menu',
    main: 'Main',
    content: 'Content',
    pages: 'Pages',
    viewWebsite: 'View website',
    manage: 'Manage',
    help: 'Help',
    madeBy: (name: string) => `${name} made your website.`,
    logOut: 'Log out',
    logOutUnsaved: 'Some changes aren’t saved and will be lost. Log out anyway?',
    noPages: 'There are no pages in lampion.config.ts yet.',
  },

  pages: {
    list: 'Your pages',
    all: 'All pages',
    back: 'Back to the list',
    page: 'Page',
    status: 'Status',
    lastPublished: 'Last published',
    notPublished: 'changes not published',
  },
  /** Lists, such as news or products. `one` is what the developer calls one item, such as "post". */
  lists: {
    add: (one: string | undefined) => (one ? `New ${one}` : 'New'),
    untitled: (one: string | undefined) => (one ? `New ${one}` : 'Without a title'),
    empty: 'Nothing here yet.',
    up: (what: string) => `Move ${what} up`,
    down: (what: string) => `Move ${what} down`,
    moved: (what: string, place: number, of: number) => `${what} is now number ${place} of ${of}`,
    newOrder: 'New order not published',
    undoOrder: 'Undo',
    publishOrder: 'Publish order',
    orderFailed: 'The order isn’t published. Someone else may have changed it just now. Look at it again.',
    itemsAreIn: 'What is in the list:',
    takeOff: 'Take off website',
    takeOffAsk: (what: string) => `Take ${what} off your website?`,
    takeOffWhat: 'Visitors can’t see it any more. You can publish it again later.',
    isOff: (what: string) => `${what} is off your website`,
    delete: 'Delete',
    deleteAsk: (what: string) => `Delete ${what}?`,
    deleteWhat: 'It goes off your website and into the bin. You can put it back later.',
    isDeleted: (what: string) => `${what} is in the bin`,
    putBack: 'Put back',
    isBack: (what: string) => `${what} is back in the list`,
    bin: (count: number) => `Bin (${number.format(count)})`,
    inBin: 'This is in the bin.',
    failed: 'That didn’t work. Check your connection and try again.',
  },
  status: {
    off: 'Not on your website',
    on: 'On your website',
    changes: (count: number) => many(count, { one: 'change not published', other: 'changes not published' }),
  },
  published: {
    done: (page: string) => `${page} is published`,
    see: 'See it',
    putBack: 'Put the old version back',
    isBack: (page: string) => `The old version of ${page} is back`,
    notBack: (page: string) => `The old version of ${page} isn’t back. Someone may have changed the page. Look in its history.`,
  },

  edit: {
    inGoogle: 'In Google',
    title: 'Title',
    slug: 'Address',
    slugHint: 'The last part of the address. When you change it, old links keep working.',
    description: 'Description in Google',
    descriptionHint: 'One or two sentences that tell people what they’ll find here.',
    changed: 'Changed',
    undo: 'Undo',
    undoWhat: (what: string) => `changes to ${what}`,
    conflict: 'Someone else changed this too.',
    conflictQuestion: 'Which one do you want to keep?',
    theirs: 'Theirs',
    yours: 'Yours',
    keepMine: 'Keep mine',
    useTheirs: 'Use theirs',
    saving: {
      saved: 'Saved',
      busy: 'Saving…',
      waiting: 'No connection. Not saved yet',
      refused: 'Not saved. Log in again',
      conflict: 'Not saved. Choose above',
    },
  },

  field: {
    noPhoto: 'No photo yet. Adding photos comes later.',
    photo: 'What is in the photo?',
    photoHint: 'For visitors who can’t see it, and for Google.',
    photoUnknown: 'Photo without a description',
    open: 'Open',
    closed: 'Closed',
    yes: 'Yes',
    no: 'No',
    choose: 'Choose',
    today: 'Today',
    noFile: 'No file yet. Adding files comes later.',
    fileLabel: 'Words of the link',
    linkLabel: 'Words of the link',
    until: 'to',
    nextDay: 'next day',
    opensAt: (day: string) => `${day}, opens at`,
    closesAt: (day: string) => `${day}, closes at`,
    inRow: (what: string, row: number) => `${what}, row ${row}`,
    row: (row: number) => `row ${row}`,
    add: (what: string) => `Add a ${what}`,
    remove: (what: string) => `Remove ${what}`,
    removed: (what: string) => `${what} removed`,
    address: {
      street: 'Street and number',
      postalCode: 'Postal code',
      city: 'City',
      region: 'State or province, if needed',
      country: 'Country',
      sameCountry: 'Same as the website',
    },
    emptyRow: 'Empty row',
    putBack: 'Put back',
  },

  /** The parts of a longer text. */
  block: {
    name: { text: 'Text', image: 'Photo', quote: 'Quote', button: 'Button' },
    nth: (name: string, place: number) => `${name}, part ${place}`,
    add: 'Add',
    addOne: { text: 'Add text', quote: 'Add a quote', button: 'Add a button' },
    up: (what: string) => `Move ${what} up`,
    down: (what: string) => `Move ${what} down`,
    moved: (what: string, place: number, of: number) => `${what} is now part ${place} of ${of}`,
    quote: 'What was said',
    source: 'Who said it',
    label: 'Words on the button',
    caption: 'Text below the photo',
    look: 'Look of the text',
    kind: 'Kind of text',
    heading: 'Heading',
    smallHeading: 'Small heading',
    bold: 'Bold',
    italic: 'Italic',
    bullets: 'List',
    numbers: 'Numbered list',
    link: 'Link',
    changeLink: 'Change the link',
    saveLink: 'Save link',
    removeLink: 'Remove link',
    linkExample: 'example.com',
    badLink: 'This link doesn’t work. Type an address such as example.com.',
  },

  /** The same page in the other languages of the website. */
  translate: {
    languages: 'Languages of this page',
    title: (page: string, language: string) => `${page} in ${language}`,
    toDo: (count: number) => many(count, { one: 'text to translate', other: 'texts to translate' }),
    pageToDo: (languages: string) => `To translate: ${languages}`,
    notYet: (language: string) => `Not on your website in ${language} yet. Translate the title first.`,
    missing: 'Not translated',
    outdated: 'Original changed',
    stillRight: 'Translation is still right',
    copy: 'Start with the original',
    different: (language: string) => `Use something else in ${language}`,
    sameAs: (language: string) => `Use the same as in ${language}`,
    leaveOut: (language: string) => `Leave this page out in ${language}`,
    visible: 'In this language',
    isIn: 'On the website',
    isOut: 'Left out',
    publishIn: 'Publish in',
    sees: (count: number, language: string) => `${many(count, { one: 'text isn’t', other: 'texts aren’t' })} up to date. Visitors see ${language} where the translation is missing.`,
  },

  check: {
    title: (page: string) => `Check your changes to ${page}`,
    titleNew: (page: string) => `Check ${page}`,
    nothing: 'Nothing to publish',
    upToDate: (page: string) => `${page} on your website is up to date.`,
    checkAndPublish: 'Check and publish',
    publish: 'Publish',
    publishing: 'Publishing…',
    keepEditing: 'Keep editing',
    fixFirst: 'Fix this first',
    conflict: (what: string) => `Someone else changed ${what} too. Choose which one to keep.`,
    changedMeanwhile: 'Someone else just changed this page. Check it again below.',
    failed: 'Publishing didn’t work. Your changes are still here. Check your connection and try again.',
    now: 'Now',
    after: 'After publishing',
    empty: 'Empty',
    photoDescription: 'Description:',
    times: (from: string, until: string) => `${from} to ${until}`,
    closed: 'closed',
    notInList: 'Not in the list',
    removed: 'removed',
    added: (what: string) => `New: ${what}`,
    onlyLook: 'Only the look of the text changed',
  },

  problem: {
    noLink: (what: string) => `${what} doesn’t work, or is empty.`,
    /** `what` is the name of a part, such as "Price list" or "Monday". */
    in: {
      required: (what) => `${what} is empty.`,
      'too-long': (what) => `${what} is too long.`,
      'bad-email': (what) => `${what} isn’t a complete email address.`,
      'bad-phone': (what) => `${what} can only have numbers and + ( ) - . /`,
      'bad-link': (what) => `${what} has a link that doesn’t work.`,
      'bad-image': (what) => `${what} has a photo that can’t be used.`,
      'out-of-range': (what) => `${what} is too high or too low.`,
      'bad-date': (what) => `${what} isn’t a day that exists.`,
      'bad-slug': (what) => `${what} is empty.`,
      'slug-taken': (what) => `${what} is already used. Choose another one.`,
      'closes-before-opening': (what) => `${what} closes before it opens.`,
      'file-not-visible': (what) => `${what} has a file that visitors can’t see.`,
    } as Partial<Record<ProblemCode | 'slug-taken', (what: string) => string>>,
    other: (what: string) => `${what} can’t be used. Ask the person who made your website.`,
    page: 'This page',
    inRow: (list: string, row: number, problem: string) => `${list}, row ${row}: ${problem}`,
    inPart: (text: string, place: number, problem: string) => `${text}, part ${place}: ${problem}`,
    thisRow: 'This row',
    thisPart: 'This part',
  },

  preview: {
    title: 'Preview',
    view: 'View',
    notYet: 'Visitors don’t see this yet.',
    old: (when: string) => `Version of ${when}`,
    notVisible: 'Visitors don’t see this.',
    gone: 'This version can’t be shown',
    silent: 'The website doesn’t answer, so you may see the published page. Ask the person who made your website.',
    of: (title: string, page: string) => `${title} of ${page}`,
  },

  history: {
    title: 'History',
    list: (page: string) => `Versions of ${page}`,
    back: 'Back to history',
    viewWhich: (when: string) => `version of ${when}`,
    use: 'Use this version',
    useWhich: (when: string) => `of ${when}`,
    first: 'First version',
    same: 'No changes',
    you: 'You',
    older: 'Show older versions',
    notLoaded: 'The history can’t be loaded. Check your connection.',
    notBack: 'This version isn’t back. Someone may have changed the page just now. Try again.',
    replace: 'Replace your changes?',
    replaceWhat: (count: number) => `${many(count, { one: 'change', other: 'changes' })} not published will be lost.`,
    replaceYes: 'Replace',
  },
};

export type Texts = typeof en;
/** The languages of the admin. Each has every text, so nothing is ever half translated. */
export const TEXTS = { en, nl } satisfies Record<string, Texts>;
export type Language = keyof typeof TEXTS;
export const LANGUAGES = Object.keys(TEXTS) as Language[];
export const isLanguage = (value: unknown): value is Language =>
  typeof value === 'string' && Object.hasOwn(TEXTS, value);

const nameOf = (tag: string) => tag.split('-')[0]!.toLowerCase();
/** What someone chose before, or else the first language of their browser that the admin has. */
export const chooseLanguage = (chosen: unknown, browser: readonly string[]): Language =>
  isLanguage(chosen) ? chosen : (browser.map(nameOf).find(isLanguage) ?? 'en');

/** Dates and times the way people write them in their own country: "en-US" or "nl-BE". */
export function withRegion(texts: Texts, browser: readonly string[]): Texts {
  const own = browser.find((tag) => tag.includes('-') && nameOf(tag) === nameOf(texts.locale));
  return own ? { ...texts, locale: own } : texts;
}

// ---------- Dates and times, written the way the language does it ----------

/** What Firestore stores as a time. */
const toDate = (time: unknown): Date => (time as { toDate(): Date }).toDate();

/** "1 January 2027" */
export const dayOf = ({ locale }: Texts, date: Date): string => date.toLocaleDateString(locale, { dateStyle: 'long' });
/** "1 January 2027 at 14:05" */
export const momentOf = ({ locale }: Texts, time: unknown): string =>
  toDate(time).toLocaleString(locale, { dateStyle: 'long', timeStyle: 'short' });

/** "Monday", or "Mon". */
export function weekday({ locale }: Texts, day: Day, length: 'long' | 'short' = 'long'): string {
  // 1 January 2024 was a Monday.
  const date = new Date(Date.UTC(2024, 0, 1 + DAYS.indexOf(day)));
  const name = date.toLocaleDateString(locale, { weekday: length, timeZone: 'UTC' });
  return name.charAt(0).toLocaleUpperCase(locale) + name.slice(1);
}
/** Stored as "17:30". Shown as "17:30" or "5:30 pm". */
export const clock = ({ locale }: Texts, time: string): string =>
  new Date(`2024-01-01T${time}:00Z`).toLocaleTimeString(locale, { timeStyle: 'short', timeZone: 'UTC' });

/** Stored as "2027-05-01T19:30", the time on the clock at the place itself. */
export const dateAndTime = ({ locale }: Texts, value: string): string =>
  new Date(`${value}:00Z`).toLocaleString(locale, { dateStyle: 'long', timeStyle: 'short', timeZone: 'UTC' });
/** "NL" becomes "Netherlands". */
export const countryName = ({ locale }: Texts, code: string): string =>
  new Intl.DisplayNames(locale, { type: 'region' }).of(code) ?? code;
/** "nl-BE" becomes "Dutch (Belgium)". */
export function languageName({ locale }: Texts, language: string): string {
  const name = new Intl.DisplayNames(locale, { type: 'language', languageDisplay: 'standard' }).of(language) ?? language;
  return name.charAt(0).toLocaleUpperCase(locale) + name.slice(1);
}
