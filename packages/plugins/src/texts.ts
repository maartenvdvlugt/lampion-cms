/** What the emails to the team say. In the language that someone chose for the admin. */
import { sameLanguage } from '@lampion-cms/core';

const en = {
  yes: 'Yes',
  no: 'No',
  test: (site: string) => ({
    subject: `Emails from ${site} work`,
    text: `This is a test. The website of ${site} can send emails.`,
  }),
  message: {
    subject: (form: string) => `New message: ${form}`,
    intro: (site: string) => `Someone filled in a form on the website of ${site}.`,
    answer: 'Reply to this email to answer them.',
    careful: 'Anyone can fill in this form. Don’t open links and don’t pay anything before you know who it is.',
    open: 'Read it in the admin:',
    last: 'This was the last email for now. More messages may have come in. Look in the admin.',
  },
};
type Texts = typeof en;

const nl: Texts = {
  yes: 'Ja',
  no: 'Nee',
  test: (site) => ({
    subject: `E-mails van ${site} werken`,
    text: `Dit is een test. De website van ${site} kan e-mails versturen.`,
  }),
  message: {
    subject: (form) => `Nieuw bericht: ${form}`,
    intro: (site) => `Iemand heeft een formulier ingevuld op de website van ${site}.`,
    answer: 'Beantwoord deze e-mail om te antwoorden.',
    careful: 'Iedereen kan dit formulier invullen. Open geen links en betaal niets voordat je weet wie het is.',
    open: 'Lees het in de admin:',
    last: 'Dit was voorlopig de laatste e-mail. Misschien zijn er meer berichten. Kijk in de admin.',
  },
};

export const textsIn = (language: string): Texts => (sameLanguage(language, 'nl') ? nl : en);
