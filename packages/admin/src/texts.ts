/**
 * Every word the admin shows, per language. Screens never hold texts of their own.
 *
 * To add a language, copy texts.nl.ts, translate it and add it to `TEXTS`. TypeScript says what
 * is missing. A text with something filled in is a function, so a translation can change the
 * order of the words. What the developer writes in lampion.config.ts isn't in here.
 */
import { DAYS, type Day, type EmailName, type EmailWords, type PluginProblem, type ProblemCode } from '@lampion-cms/core';
import { plural } from './plurals.ts';
import { nl } from './texts.nl.ts';
import type { TipCode } from './tips.ts';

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
  close: 'Close',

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

  media: {
    title: 'Media',
    upload: 'Upload',
    take: 'Take photo',
    photo: 'Photo',
    file: 'File',
    uploaded: 'Uploaded photos and files',
    ofWebsite: 'Part of your website',
    ofWebsiteMeans: 'These came with your website. You can use them on every page.',
    ofMaker: 'The person who made your website can change this photo.',
    empty: 'No photos or files of your own yet.',
    noPhotos: 'No photos yet.',
    noFiles: 'No files yet. A file to download is a PDF.',
    more: 'Show more',
    off: 'To add your own photos and files, switch on uploading in',
    offAskOwner: 'To add your own photos and files, ask an owner to switch on uploading.',
    choosePhoto: 'Choose a photo',
    chooseFile: 'Choose a file',
    another: 'Choose another',
    removePhoto: 'Remove photo',
    removeFile: 'Remove file',
    view: 'View file',
    decorative: 'Only decoration, nothing to tell',
    name: 'Name',
    addPhoto: 'Add photo',
    addFile: 'Add file',
    photoAdded: 'Photo added',
    fileAdded: 'File added',
    save: 'Save',
    saved: 'Saved',
    keepsOwn: 'Pages that already have this photo keep their own description.',
    usedOn: (pages: string) => `Used on: ${pages}. Remove it there before you delete it.`,
    notUsed: 'Not used on any page.',
    deleteAsk: 'Delete this for good?',
    deleteWhat: 'Nobody can bring it back. Old versions of pages in the history will miss it.',
    deleted: 'Deleted for good',
    problem: {
      kind: 'This can’t be used. Choose a photo (JPG, PNG, WebP or GIF) or a PDF.',
      size: 'This is too big. It can be 5 MB at most, and a GIF 2400 pixels wide or high.',
      noAlt: 'Say what is in the photo, or choose “Only decoration”.',
      noName: 'Give the file a name.',
      used: 'A page uses this, so it isn’t deleted.',
      failed: 'That didn’t work. Check your connection and try again.',
    },
  },

  /** What visitors sent with a form. */
  messages: {
    title: 'Messages',
    new: (count: number) => (count > 99 ? 'more than 99 new messages' : many(count, { one: 'new message', other: 'new messages' })),
    isNew: 'New:',
    empty: 'No messages yet.',
    nobody: 'No name',
    language: 'Language of the website',
    reply: 'Reply by email',
    to: (name: string) => `to ${name}`,
    from: (name: string) => `message from ${name}`,
    older: 'Show older messages',
    select: 'Select',
    all: 'Select all',
    deleteChosen: (count: number) => `Delete (${number.format(count)})`,
    deleteAsk: (count: number) => `Delete ${many(count, { one: 'message', other: 'messages' })} for good?`,
    deleteWhat: 'Nobody can undo this.',
    deleted: (count: number) => `${many(count, { one: 'message', other: 'messages' })} deleted`,
    failed: 'That didn’t work. Check your connection and try again.',
    kept: (days: number) => `Deleted after ${number.format(days)} days.`,
    off: 'Forms are off. Visitors can’t send you messages. Switch them on in',
    offAskOwner: 'Forms are off. Visitors can’t send messages. An owner can switch them on.',
  },

  settings: {
    title: 'Settings',
    forms: 'Forms',
    formsOpen: 'Visitors can send messages',
    keep: 'Keep messages',
    keepWhy: 'Older messages are deleted for good when someone opens the admin. Messages hold personal data, so don’t keep them longer than you need.',
    days: (count: number) => many(count, { one: 'day', other: 'days' }),
    always: 'Always',
    shorterAsk: 'Delete older messages?',
    shorterWhat: (days: number) => `Messages older than ${number.format(days)} days are deleted now, also new ones. Nobody can bring them back.`,
    shorterYes: 'Delete older messages',
    saving: 'Saving…',
    saved: 'Saved',
    failed: 'That isn’t saved. Check your connection and try again.',
    plan: 'Your Firebase plan',
    planWhy: 'Choose the plan that your project has at Firebase. Changing it here doesn’t change what you pay.',
    plans: {
      spark: { name: 'Spark', about: 'Free. Everything works, except uploading and other extras.' },
      blaze: { name: 'Blaze', about: 'You pay Google for what you use. Uploading and other extras are possible.' },
    },
    signUp: 'Who can become a member?',
    signUpWhy: 'Members see pages that others can’t. You choose those pages with “Who sees this?”.',
    signUps: {
      approval: { name: 'Who you approve', about: 'New requests come in People.' },
      open: { name: 'Anyone with an email address', about: 'They get in at once. Don’t use this for anything private.' },
      closed: { name: 'Nobody new', about: 'Members you have now keep their access.' },
    },
    extras: 'Extras with Blaze',
    uploads: 'Upload photos and files',
    uploadsCost: 'Google may charge for this. For a small website that is usually little.',
    costs: 'What does it cost?',
    costsWhat: 'Google counts how much you store, and how much visitors download. Lampion makes photos smaller to keep both low.',
    costsFree: 'The first 5 GB stored and 100 GB downloaded each month are free, but only when your files are stored in the US regions us-central1, us-east1 or us-west1.',
    prices: 'Current prices',
    budget: 'Get an email when costs go up',
    budgetSteps: [
      'Open your project in the Firebase console.',
      'Go to Settings, Usage and billing, Details & settings.',
      'Under Budget alerts, create a budget. Choose an amount, such as 5 a month.',
      'Choose when you want an email, such as at 50% and 100%.',
    ],
    noCap: 'This only warns you. Firebase doesn’t stop, and the costs can go on.',
    console: 'Firebase console',
    googleHelp: 'Google’s explanation',
    toBlaze: 'How do I get Blaze?',
    toBlazeSteps: [
      'Open your project in the Firebase console.',
      'Choose Upgrade, and then Blaze. Google asks for a payment card.',
      'Set a budget alert when Google offers it.',
      'Open Storage and choose Get started.',
      'Come back here and choose Blaze.',
    ],
    noStorage: 'Firebase can’t store files yet. Open Storage in the Firebase console and choose Get started. Does it still not work? Ask the person who made your website to install the rules for Storage.',
    noBucket: 'The admin doesn’t know where to store files. Ask the person who made your website to add “storageBucket”.',
  },

  /** Extras with a server function. The developer installs them. `service` is a name such as "Netlify". */
  plugins: {
    rebuild: 'Website update',
    rebuildWhat: (service: string) => `About a minute after you publish, ${service} makes your website again. That can take a few minutes.`,
    rebuildNow: 'Update the website now',
    rebuilt: (when: string) => `Works. Last time: ${when}.`,
    emails: 'Emails',
    testEmail: 'Send me a test email',
    emailed: (when: string) => `Last email sent: ${when}.`,
    noEmail: 'The test goes to the address you log in with. Nothing in your mailbox? Look in the spam folder.',
    /** Only for Resend. */
    own: 'Own login emails and invitations',
    ownWhy: 'Instead of the standard emails of Firebase, which say little about your website. When the service doesn’t work, Firebase takes over.',
    inAmerica: 'Resend keeps the emails in the United States. Say that in your privacy notice.',
    messagesTo: 'Email for a new message',
    messagesToWhy: (count: number) => `At most ${count} people, 10 emails an hour and 30 a day. All messages stay under Messages.`,
    waiting: 'Waiting for an answer…',
    notTested: 'Not tried yet. Use the button below.',
    silent: 'No answer. Ask the person who made your website to install the plug-ins.',
    problem: {
      'no-key': (service: string) => `The key for ${service} is missing or wrong. Ask the person who made your website.`,
      refused: (service: string) => `${service} refused it. Ask the person who made your website to check the key.`,
      unavailable: (service: string) => `${service} didn’t answer. Try again later.`,
      'no-rights': () => 'Firebase doesn’t let us make login links. Ask the person who made your website.',
    } as Record<PluginProblem, (service: string) => string>,
  },

  /** The screen with the words of one email. */
  emails: {
    name: { password: 'New password', confirm: 'Confirm email address', invite: 'Invitation for the team' } as Record<EmailName, string>,
    when: {
      password: 'For people who forgot their password.',
      confirm: 'For people who make a login.',
      invite: 'For people you invite under People.',
    } as Record<EmailName, string>,
    part: { subject: 'Subject', text: 'Text', button: 'On the button', after: 'Small text below' } as Record<keyof EmailWords, string>,
    language: 'Language of the email',
    preview: 'What people get',
    previewWhy: 'Lampion adds the name of your website and the right link behind the button.',
    use: 'Use this text',
    used: 'From now on, people get this text.',
    incomplete: 'Fill in the subject, the text and the button.',
    standard: 'Back to the standard text',
    standardBack: 'The standard text is back.',
    test: 'Send me a test',
    testSent: 'Sent to the address you log in with.',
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
    send: 'Send by email',
    sent: (email: string) => `The invitation is on its way to ${email}.`,
    notSent: 'The email didn’t go out. Share the link yourself.',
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

  /** Visitors who signed up on the website. */
  visitors: {
    title: 'Members',
    what: 'They log in on your website, and see the pages that are only for members. They can’t use this admin.',
    waiting: 'Waiting for you',
    waitingCount: (count: number) => many(count, { one: 'request', other: 'requests' }),
    list: 'Members and people without access',
    status: { waiting: 'New request', member: 'Member', off: 'No access' },
    empty: 'Nobody has signed up yet.',
    closed: 'Nobody can sign up now. Change that in',
    approve: 'Approve',
    refuse: 'Refuse',
    allow: 'Give access',
    switchOff: 'Switch off access',
    allowed: (name: string) => `${name} is now a member. Let them know: no email is sent.`,
    isOff: (name: string) => `${name} has no access`,
    refuseAsk: (name: string) => `Refuse ${name}?`,
    offAsk: (name: string) => `Switch off access for ${name}?`,
    offWhat: 'They can’t see pages for members, and can’t sign up again with this email address. You can change this later.',
    forget: 'Remove',
    forgetWho: (name: string) => `Remove ${name}`,
    forgetAsk: (name: string) => `Remove ${name} from this list?`,
    forgetWhat: 'After this they can sign up again.',
    forgotten: (name: string) => `${name} is off the list`,
    find: 'Find by email address',
    notFound: 'Nobody found.',
  },

  menu: {
    title: 'Menu',
    main: 'Main',
    content: 'Content',
    pages: 'Pages',
    viewWebsite: 'View website',
    manage: 'Manage',
    logOut: 'Log out',
    logOutUnsaved: 'Some changes aren’t saved and will be lost. Log out anyway?',
    noPages: 'There are no pages in lampion.config.ts yet.',
  },

  /** Words in “ ” are names of buttons and screens. A test checks that they exist. */
  updates: {
    title: 'Version',
    version: (version: string) => `Lampion ${version}.`,
    state: { none: 'This is the newest one.', new: 'There is a newer one.', security: 'There is a security update.' },
    news: { new: 'There is a new version of Lampion', security: 'There is a security update for your website' },
    ask: (name: string) => `Ask ${name} to install it.`,
    askMaker: 'Ask the person who made your website to install it.',
    mail: (name: string) => `Email ${name}`,
    how: 'How to update',
    later: 'Not now',
    off: 'Looking for new versions is off.',
    subject: {
      new: (website: string) => `New version of Lampion for ${website}`,
      security: (website: string) => `Security update for ${website}`,
    },
    body: (now: string, next: string, how: string) => `Hello,\n\nCan you update Lampion on our website? We have version ${now}, and ${next} is out.\n\nHow to do it: ${how}\n`,
  },

  help: {
    title: 'Help',
    madeBy: (name: string) => `${name} made your website`,
    change: 'Change a page',
    changeSteps: ['Open the page under “Pages”, and type. It saves by itself.', 'Visitors see nothing until you publish.'],
    publish: 'Put changes on your website',
    publishSteps: ['On the page, choose “Check and publish”.', 'Look at what changes, and choose “Publish”.'],
    back: 'Put an old version back',
    backSteps: ['Open the page, and choose “History”.', 'Look at a version, and choose “Use this version”.', 'Check it and publish it.'],
    list: (list: string) => `Add something to ${list}`,
    listSteps: (list: string, button: string) => [`Open ${list} in the menu, and choose ${button}.`, 'Fill it in, and publish it. “Take off website” hides it again.'],
    photo: 'Change a photo',
    photoSteps: ['On the page, choose “Choose another” at the photo.', 'Say what is in the photo, for people who can’t see it.'],
    translate: 'Translate a page',
    translateSteps: ['Open the page, and choose the language at the top.', 'Type the translation below the original, and publish it.'],
    members: 'Show a page only to members',
    membersSteps: ['On the page, go to “Who sees this?”.', 'Choose “Only members”, and publish it.'],
    answer: 'Answer a message',
    answerSteps: ['Open “Messages”, and choose the message.', 'Choose “Reply by email”. Your own email program opens.'],
    invite: 'Let someone help you',
    inviteSteps: ['Open “People”, and choose “Invite someone”.', 'Send them the link. It works for one week.'],
    phone: 'Use this on your phone',
    phoneSteps: ['Open the address of this page on your phone, and log in.', 'In the menu of the browser, choose to add it to your home screen.'],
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
    purge: 'Delete for good',
    purgeWhich: (what: string) => `Delete ${what} for good`,
    purgeAsk: (what: string) => `Delete ${what} for good?`,
    purgeWhat: 'All its old versions go too. Nobody can bring it back.',
    purged: (what: string) => `${what} is gone for good`,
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
    /** When another service has to make the website again. */
    soon: 'Visitors see it in a few minutes.',
    putBack: 'Put the old version back',
    isBack: (page: string) => `The old version of ${page} is back`,
    notBack: (page: string) => `The old version of ${page} isn’t back. Someone may have changed the page. Look in its history.`,
  },

  edit: {
    inGoogle: 'In Google',
    title: 'Title',
    slug: 'Address',
    slugHint: 'The last part of the address. When you change it, old links keep working.',
    audience: 'Who sees this?',
    audienceHint: 'Members log in on your website first. What is for members stays out of Google.',
    audiences: { public: 'Everyone', members: 'Only members' },
    openFiles: 'Photos and files that you added when this was for everyone can still be opened by who knows their address. Upload them again to protect them.',
    searchTitle: 'Title in Google',
    searchTitleHint: 'Google shows about 60 characters. Leave it empty to use the name of the page.',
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
      deleted: 'Deleted for good',
    },
    deleted: 'This was deleted for good',
    deletedMeans: 'An owner did that while it was open here. What you typed after that isn’t saved.',
  },

  field: {
    photo: 'What is in the photo?',
    photoHint: 'For visitors who can’t see it, and for Google.',
    photoUnknown: 'Photo without a description',
    open: 'Open',
    closed: 'Closed',
    yes: 'Yes',
    no: 'No',
    choose: 'Choose',
    today: 'Today',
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
    gone: 'No longer exists',
    find: 'Search by title',
    nothing: 'Nothing found',
    full: (max: number) => `You can choose ${max}. Remove one to choose another.`,
    done: 'Done',
    chosen: (count: number) => `${count} chosen`,
    putBack: 'Put back',
  },

  /** The parts of a longer text. */
  block: {
    name: { text: 'Text', image: 'Photo', quote: 'Quote', button: 'Button' },
    nth: (name: string, place: number) => `${name}, part ${place}`,
    add: 'Add',
    addOne: { text: 'Add text', image: 'Add a photo', quote: 'Add a quote', button: 'Add a button' },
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

  /** What would help more visitors. Never say that a website is accessible: we only check the content. */
  tips: {
    title: 'Accessibility',
    about: 'Tips for your texts and photos. We don’t check the design.',
    tip: 'Tip',
    tips: 'Tips',
    optional: 'You can also publish without them.',
    count: (count: number) => many(count, { one: 'tip', other: 'tips' }),
    why: 'Why?',
    row: (place: number) => `row ${place}`,
    part: (place: number) => `part ${place}`,
    /** `words` is the text that it is about. */
    says: {
      'no-alt': () => 'Photo has no description',
      'alt-is-file-name': (words) => `“${words}” doesn’t say what is in the photo`,
      'starts-with-small-heading': (words) => `Small heading “${words}” comes before a heading`,
      'bold-as-heading': (words) => `“${words}” looks like a heading, but isn’t one`,
      capitals: (words) => `“${words}” is all capitals`,
      'long-text': (words) => `Long paragraph: “${words}”`,
      'vague-link': (words) => `Link “${words}” doesn’t say where it goes`,
      'address-as-link': (words) => `Link “${words}” is an address, not words`,
      'link-without-words': () => 'Link has no words',
      'not-translated': (_, count) => many(count, { one: 'text isn’t translated', other: 'texts aren’t translated' }),
    } as Record<TipCode, (words: string, count: number) => string>,
    because: {
      'no-alt': 'People who can’t see the photo don’t know what it shows.',
      'alt-is-file-name': 'People who can’t see the photo hear these words instead.',
      'starts-with-small-heading': 'Many people who listen to a page jump from heading to heading. A missing step is confusing.',
      'bold-as-heading': 'People who listen to a page jump from heading to heading, and miss this one.',
      capitals: 'Words in capitals are slower to read, especially with dyslexia.',
      'long-text': 'Short paragraphs are easier to read, above all on a phone.',
      'vague-link': 'Some people hear only a list of the links on a page.',
      'address-as-link': 'A screen reader can read the whole address out loud, sign by sign.',
      'link-without-words': 'People who can’t see the link don’t know that it is there.',
      'not-translated': 'Visitors see these in another language. A screen reader may read them with the wrong pronunciation.',
    } as Record<TipCode, string>,
    fix: {
      'no-alt': 'Describe photo',
      'alt-is-file-name': 'Describe photo',
      'starts-with-small-heading': 'Change heading',
      'bold-as-heading': 'Make it a heading',
      capitals: 'Change text',
      'long-text': 'Split text',
      'vague-link': 'Change link',
      'address-as-link': 'Change link',
      'link-without-words': 'Add words',
      'not-translated': 'Translate',
    } as Record<TipCode, string>,
    none: 'No tips right now',
    noneYet: 'No tips in what we checked so far',
    solved: (page: string, count: number) => `${page}: ${many(count, { one: 'tip', other: 'tips' })} solved, not on your website yet`,
    checking: (lists: string) => `Checking ${lists}…`,
    checked: (list: string, count: number) => `${list}: ${number.format(count)} checked, and there are more.`,
    more: 'Check more',
    failed: (list: string) => `${list} can’t be checked now. Check your connection.`,
    again: 'Try again',
    what: 'What do we check?',
    whatText: [
      'Descriptions of photos, headings, links, capitals, long paragraphs and missing translations. Also in changes you haven’t published.',
      'No tips doesn’t mean that everyone can use your website, or that it follows the law. Colours, buttons and menus count too.',
    ],
    ask: (name: string) => `${name} made your website and can check those.`,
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
      'too-many': (what) => `${what} has too many. Remove some.`,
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
    also: (names: string) => `Also shows: ${names}.`,
    more: (count: number) => `${count} more`,
    silent: (admin: string) => `The website doesn’t answer, so you may see the published page. Ask the person who made your website to check whether it knows this address of the admin: ${admin}`,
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
