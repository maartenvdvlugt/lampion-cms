/** What editors can change. The website and the admin both use this file. */
import { defineConfig, field, sets } from '@lampion-cms/core';

const heading = field.text({ label: 'Heading', hint: 'The large text at the top of the page.', required: true, maxLength: 120 });

export default defineConfig({
  // Choose the language once, such as "en" or "nl-NL". The address is where visitors find the website.
  site: { name: 'My website', url: 'https://my-website.example', language: 'en' },
  types: {
    home: {
      label: 'Home page',
      about: 'The first page visitors see',
      amount: 'one',
      path: '/',
      fields: { heading, text: field.longText({ label: 'Introduction' }) },
    },
    about: {
      label: 'About us',
      amount: 'one',
      path: '/about',
      fields: { heading, text: field.richText({ label: 'Text' }) },
    },
    contact: {
      label: 'Contact',
      about: 'Opening hours, phone number, email',
      amount: 'one',
      path: '/contact',
      fields: {
        heading,
        phone: field.phone({ label: 'Phone number' }),
        email: field.email({ label: 'Email address' }),
        hours: field.openingHours({ label: 'Opening hours' }),
      },
    },
    newsPage: {
      label: 'News page',
      about: 'The heading above the list of news',
      amount: 'one',
      path: '/news',
      fields: { heading },
    },
    news: { ...sets.en.blogPost, label: 'News', path: '/news/:slug' },
  },
});
