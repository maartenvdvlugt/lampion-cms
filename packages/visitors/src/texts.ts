/**
 * The words on the account page. Your website can replace each of them, and add its own language.
 * Plain texts and no functions, so a server can hand them to the browser. `{email}` is filled in.
 */
const en = {
  logIn: 'Log in',
  logOut: 'Log out',
  email: 'Email address',
  password: 'Password',
  signUp: 'Create an account',
  name: 'Your name',
  newPassword: 'Choose a password',
  atLeast: 'At least {count} characters.',
  hasAccount: 'I already have an account',
  needsApproval: 'We look at every request ourselves, so it can take a while.',
  forgot: 'Forgot your password?',
  chooseNew: 'Choose a new password',
  send: 'Send me a link',
  sent: 'Check your email',
  sentTo: 'If {email} has an account, you’ll get an email with a link.',
  back: 'Back to log in',

  confirm: 'Confirm your email address',
  openLink: 'Open the link in the email we sent to {email}. Then come back here.',
  opened: 'I opened the link',
  notYet: 'Your address isn’t confirmed yet. Look in your spam folder too.',
  again: 'Send the email again',
  sentAgain: 'Sent. It can take a minute.',

  waiting: 'Your request is in',
  waitingWhat: 'You can see the pages for members once we’ve approved it. Come back later and look here.',
  member: 'You’re logged in',
  memberWhat: 'You can see the pages for members.',
  refused: 'You don’t have access',
  refusedWhat: 'You can’t see the pages for members. Is that a mistake? Contact us.',
  closed: 'You can’t sign up here',
  closedWhat: 'We don’t take new members right now.',
  as: 'Logged in as {email}',

  delete: 'Delete my account',
  deleteWhat: 'Your account and everything we know about it will be gone. Type your password to confirm.',
  deleted: 'Your account is gone',

  /** On a page that only members may see. */
  forMembers: 'This page is for members',
  maybeForMembers: 'Is it a page for members?',
  loading: 'Loading…',
  failed: 'This page can’t be loaded. Check your connection and try again.',
  tryAgain: 'Try again',
  file: 'Download',

  offline: 'No connection. Check your internet and try again.',
  tooMany: 'Too many tries. Wait a few minutes.',
  wrong: 'This email address and password don’t work. Check both.',
  badEmail: 'This isn’t a complete email address.',
  weak: 'Choose a longer password, with numbers or symbols.',
  hasLogin: 'This email address already has an account. Log in, or choose a new password.',
  team: 'This login is for managing the website. Use it there, and not here.',
  other: 'That didn’t work. Try again in a minute.',
};
export type AccountTexts = Record<keyof typeof en, string>;

const nl: AccountTexts = {
  logIn: 'Inloggen',
  logOut: 'Uitloggen',
  email: 'E-mailadres',
  password: 'Wachtwoord',
  signUp: 'Account maken',
  name: 'Je naam',
  newPassword: 'Kies een wachtwoord',
  atLeast: 'Minstens {count} tekens.',
  hasAccount: 'Ik heb al een account',
  needsApproval: 'We bekijken elke aanvraag zelf, dus het kan even duren.',
  forgot: 'Wachtwoord vergeten?',
  chooseNew: 'Kies een nieuw wachtwoord',
  send: 'Stuur me een link',
  sent: 'Kijk in je mail',
  sentTo: 'Als {email} een account heeft, krijg je een mail met een link.',
  back: 'Terug naar inloggen',

  confirm: 'Bevestig je e-mailadres',
  openLink: 'Open de link in de mail die we naar {email} hebben gestuurd. Kom daarna hier terug.',
  opened: 'Ik heb de link geopend',
  notYet: 'Je adres is nog niet bevestigd. Kijk ook bij je spam.',
  again: 'Stuur de mail opnieuw',
  sentAgain: 'Verstuurd. Het kan een minuut duren.',

  waiting: 'Je aanvraag is binnen',
  waitingWhat: 'Je ziet de pagina’s voor leden zodra we je aanvraag hebben goedgekeurd. Kijk hier later nog eens.',
  member: 'Je bent ingelogd',
  memberWhat: 'Je kunt de pagina’s voor leden bekijken.',
  refused: 'Je hebt geen toegang',
  refusedWhat: 'Je kunt de pagina’s voor leden niet bekijken. Klopt dat niet? Neem contact met ons op.',
  closed: 'Je kunt je hier niet aanmelden',
  closedWhat: 'We nemen nu geen nieuwe leden aan.',
  as: 'Ingelogd als {email}',

  delete: 'Mijn account verwijderen',
  deleteWhat: 'Je account en alles wat we daarvan weten zijn dan weg. Typ je wachtwoord om dit te bevestigen.',
  deleted: 'Je account is weg',

  forMembers: 'Deze pagina is voor leden',
  maybeForMembers: 'Is het een pagina voor leden?',
  loading: 'Laden…',
  failed: 'Deze pagina kan niet worden geladen. Controleer je verbinding en probeer het opnieuw.',
  tryAgain: 'Opnieuw proberen',
  file: 'Downloaden',

  offline: 'Geen verbinding. Controleer je internet en probeer het opnieuw.',
  tooMany: 'Te veel pogingen. Wacht een paar minuten.',
  wrong: 'Dit e-mailadres en wachtwoord werken niet. Controleer ze allebei.',
  badEmail: 'Dit is geen volledig e-mailadres.',
  weak: 'Kies een langer wachtwoord, met cijfers of leestekens.',
  hasLogin: 'Dit e-mailadres heeft al een account. Log in, of kies een nieuw wachtwoord.',
  team: 'Deze login is voor het beheer van de website. Gebruik hem daar, en niet hier.',
  other: 'Dat lukte niet. Probeer het over een minuut opnieuw.',
};

export const ACCOUNT_TEXTS: Readonly<Record<string, AccountTexts>> = { en, nl };

/** The words in this language, or else in English. `own` are the ones that your website replaces. */
export const accountTexts = (language: string, own: Partial<AccountTexts> = {}): AccountTexts => ({
  ...(ACCOUNT_TEXTS[language.split('-')[0] ?? ''] ?? en),
  ...own,
});
