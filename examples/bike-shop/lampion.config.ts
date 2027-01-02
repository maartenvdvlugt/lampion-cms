import { defineConfig, field } from '@lampion-cms/core';

const heading = field.text({
  label: 'Heading',
  hint: 'The large text at the top of the page.',
  required: true,
  maxLength: 120,
});
const photo = field.image({ label: 'Photo', shape: '16:9' });

export default defineConfig({
  site: {
    name: 'Kade Cycles',
    url: 'https://kadecycles.example',
    language: 'en',
    // Leave this out on a website with one language. The admin then shows nothing about languages.
    otherLanguages: { nl: {} },
    country: 'NL',
    currency: 'EUR',
    timeZone: 'Europe/Amsterdam',
  },
  // Visitors can log in, for the pages of the riding club.
  visitors: { account: '/account' },
  // Editors can choose these, also without uploading.
  photos: [
    { address: '/photos/canal.svg', alt: 'A red bike beside the canal at sunset' },
    { address: '/photos/bench.svg', alt: 'A bike on the workbench with tools behind it' },
    { address: '/photos/shop.svg', alt: 'The front of our shop with a bike outside' },
  ],
  types: {
    home: {
      label: 'Home page',
      about: 'The first page visitors see',
      amount: 'one',
      path: '/',
      fields: {
        notice: field.text({
          label: 'Short notice',
          hint: 'Shown above everything else. Leave it empty to show nothing.',
        }),
        heading,
        text: field.longText({ label: 'Introduction' }),
        photo,
      },
    },
    repairs: {
      label: 'Repairs',
      about: 'Price list, explanation, photo',
      amount: 'one',
      path: '/repairs',
      paths: { nl: '/reparaties' },
      fields: {
        heading,
        text: field.longText({ label: 'Explanation' }),
        prices: field.list({
          label: 'Price list',
          itemLabel: 'price',
          fields: {
            name: field.text({ label: 'Repair', required: true }),
            price: field.text({ label: 'Price', required: true }),
          },
        }),
        photo,
      },
    },
    contact: {
      label: 'Contact',
      about: 'Opening hours, phone number, email, address',
      amount: 'one',
      path: '/contact',
      describes: 'location',
      fields: {
        heading,
        hours: field.openingHours({ label: 'Opening hours' }),
        phone: field.phone({ label: 'Phone number' }),
        email: field.email({ label: 'Email address' }),
        address: field.address({ label: 'Address' }),
        photo,
      },
    },
    about: {
      label: 'About us',
      about: 'The story of the shop',
      amount: 'one',
      path: '/about',
      fields: { heading, text: field.richText({ label: 'Text', required: true }), photo },
    },
    newsPage: {
      label: 'News page',
      about: 'The heading above the list of news',
      amount: 'one',
      path: '/news',
      paths: { nl: '/nieuws' },
      fields: { heading },
    },
    bikesPage: {
      label: 'Bikes page',
      about: 'The text above the bikes for sale',
      amount: 'one',
      path: '/bikes',
      fields: { heading, text: field.longText({ label: 'Introduction' }) },
    },
    news: {
      label: 'News',
      itemLabel: 'post',
      about: 'Short posts about the workshop',
      amount: 'many',
      path: '/news/:slug',
      paths: { nl: '/nieuws/:slug' },
      order: { field: 'date', first: 'highest' },
      fields: {
        date: field.date({ label: 'Date', required: true }),
        text: field.richText({ label: 'Text', required: true }),
        topic: field.choice({ label: 'Topic', options: { workshop: 'Workshop', rides: 'Rides' } }),
        photo,
        related: field.related({ label: 'Read more', hint: 'Shown below the post.', to: ['news', 'repairs', 'bikes'], max: 3 }),
      },
    },
    bikes: {
      label: 'Bikes for sale',
      itemLabel: 'bike',
      about: 'Second-hand bikes, in the order you choose',
      amount: 'many',
      path: '/bikes/:slug',
      order: 'by hand',
      fields: {
        price: field.price({ label: 'Price', required: true }),
        text: field.richText({ label: 'Description' }),
        extras: field.choices({ label: 'Comes with', options: { lights: 'Lights', lock: 'Lock', rack: 'Rear rack', basket: 'Basket' } }),
        photo,
        leaflet: field.file({ label: 'Leaflet' }),
      },
    },
    reviews: {
      label: 'Reviews',
      itemLabel: 'review',
      about: 'What customers say, on the home page',
      amount: 'many',
      titleLabel: 'Name',
      // Without a path, a review has no page of its own. Preview opens the page that shows it.
      shownOn: 'home',
      fields: { text: field.longText({ label: 'What they say', required: true, maxLength: 300 }) },
    },
    clubPage: {
      label: 'Club page',
      about: 'The text above the rides, for members',
      amount: 'one',
      path: '/club',
      audience: 'members',
      fields: { heading, text: field.longText({ label: 'Introduction' }) },
    },
    clubRides: {
      label: 'Club rides',
      itemLabel: 'ride',
      about: 'Routes for members of the riding club',
      amount: 'many',
      path: '/club/:slug',
      section: 'club',
      audience: 'members',
      fields: {
        text: field.richText({ label: 'Route' }),
        distance: field.number({ label: 'Distance in kilometres', min: 0 }),
        map: field.link({ label: 'Link to the map' }),
      },
    },
  },
  forms: {
    contact: {
      label: 'Contact form',
      fields: {
        name: field.text({ label: 'Your name', required: true, maxLength: 100 }),
        email: field.email({ label: 'Your email address', hint: 'We only use it to answer you.', required: true }),
        topic: field.choice({ label: 'What is it about?', options: { repair: 'A repair', bike: 'A bike for sale', other: 'Something else' } }),
        days: field.choices({ label: 'When can you come by?', options: { week: 'On a weekday', saturday: 'On Saturday' } }),
        message: field.longText({ label: 'Your message', required: true, maxLength: 3000 }),
      },
      // Above the field with that name. The fields below it belong together.
      headings: { name: 'About you', topic: 'Your question' },
      examples: { message: 'The gears of my city bike slip' },
      button: 'Send',
      sent: 'Thank you. We answer within two days.',
      failed: 'Your message wasn’t sent. Try again later, or call us.',
      translations: {
        nl: {
          fields: {
            name: { label: 'Je naam' },
            email: { label: 'Je e-mailadres', hint: 'We gebruiken het alleen om te antwoorden.' },
            topic: { label: 'Waar gaat het over?', options: { repair: 'Een reparatie', bike: 'Een fiets die te koop staat', other: 'Iets anders' } },
            days: { label: 'Wanneer kun je langskomen?', options: { week: 'Doordeweeks', saturday: 'Op zaterdag' } },
            message: { label: 'Je bericht' },
          },
          headings: { name: 'Over jou', topic: 'Je vraag' },
          examples: { message: 'De versnelling van mijn stadsfiets slipt' },
          button: 'Versturen',
          sent: 'Bedankt. We antwoorden binnen twee dagen.',
          failed: 'Je bericht is niet verstuurd. Probeer het later nog eens, of bel ons.',
        },
      },
    },
  },
  // Extras that need Firebase's Blaze plan. See docs/plug-ins.md.
  plugins: {
    region: 'europe-west1',
    rebuild: { host: 'netlify' },
    email: { service: 'lettermint', from: 'website@kadecycles.example' },
  },
});
