/**
 * Ready-made types for things many websites have. Nothing in Lampion needs them.
 *
 *     products: { ...sets.en.product, path: '/products/:slug' },
 *
 * A set is ordinary config, so you can change every part of it. To add or leave out fields:
 *
 *     const { brand, ...product } = sets.en.product.fields;
 *     bikes: { ...sets.en.product, label: 'Bikes', fields: { ...product, size: field.text({ label: 'Size' }) } },
 *
 * They are here in the languages of the admin. Editors see these words, so change them
 * to what your client says.
 */
import { field } from './fields.ts';

/** TypeScript checks that every language has every word. */
interface Words {
  photo: string;
  email: string;
  phone: string;
  phoneHint: string;
  address: string;
  name: string;
  blogPost: { label: string; about: string; title: string; date: string; text: string; author: string };
  product: {
    label: string; about: string; price: string; priceHint: string; text: string; brand: string;
    availability: string; inStock: string; soldOut: string; onOrder: string;
  };
  event: {
    label: string; about: string; start: string; end: string; place: string; placeHint: string; text: string;
    price: string; tickets: string; status: string; statusHint: string; cancelled: string; postponed: string;
  };
  teamMember: { label: string; about: string; role: string; text: string };
  location: { label: string; about: string; hours: string; map: string };
  faq: { label: string; about: string; question: string; answer: string };
}

const setsIn = (words: Words) => {
  const photo = field.image({ label: words.photo });
  const email = field.email({ label: words.email });
  const phone = field.phone({ label: words.phone, hint: words.phoneHint });

  return {
    blogPost: {
      amount: 'many',
      describes: 'blogPost',
      label: words.blogPost.label,
      about: words.blogPost.about,
      titleLabel: words.blogPost.title,
      order: { field: 'date', first: 'highest' },
      fields: {
        date: field.date({ label: words.blogPost.date, required: true }),
        photo,
        text: field.richText({ label: words.blogPost.text, required: true }),
        author: field.text({ label: words.blogPost.author }),
      },
    },
    product: {
      amount: 'many',
      describes: 'product',
      label: words.product.label,
      about: words.product.about,
      titleLabel: words.name,
      order: 'title',
      fields: {
        photo,
        price: field.price({ label: words.product.price, hint: words.product.priceHint }),
        availability: field.choice({
          label: words.product.availability,
          options: { inStock: words.product.inStock, soldOut: words.product.soldOut, onOrder: words.product.onOrder },
        }),
        text: field.richText({ label: words.product.text }),
        brand: field.text({ label: words.product.brand }),
      },
    },
    event: {
      amount: 'many',
      describes: 'event',
      label: words.event.label,
      about: words.event.about,
      titleLabel: words.name,
      order: { field: 'start', first: 'lowest' },
      fields: {
        start: field.dateTime({ label: words.event.start, required: true }),
        end: field.dateTime({ label: words.event.end }),
        place: field.text({ label: words.event.place, hint: words.event.placeHint }),
        address: field.address({ label: words.address }),
        photo,
        text: field.richText({ label: words.event.text }),
        price: field.price({ label: words.event.price }),
        tickets: field.link({ label: words.event.tickets }),
        status: field.choice({
          label: words.event.status,
          hint: words.event.statusHint,
          options: { cancelled: words.event.cancelled, postponed: words.event.postponed },
        }),
      },
    },
    teamMember: {
      amount: 'many',
      describes: 'teamMember',
      label: words.teamMember.label,
      about: words.teamMember.about,
      titleLabel: words.name,
      order: 'by hand',
      fields: {
        role: field.text({ label: words.teamMember.role }),
        photo,
        text: field.longText({ label: words.teamMember.text }),
        email,
        phone,
      },
    },
    location: {
      amount: 'many',
      describes: 'location',
      label: words.location.label,
      about: words.location.about,
      titleLabel: words.name,
      order: 'title',
      fields: {
        address: field.address({ label: words.address, required: true }),
        hours: field.openingHours({ label: words.location.hours }),
        phone,
        email,
        photo,
        map: field.link({ label: words.location.map }),
      },
    },
    faq: {
      amount: 'many',
      label: words.faq.label,
      about: words.faq.about,
      titleLabel: words.faq.question,
      order: 'by hand',
      fields: {
        answer: field.richText({ label: words.faq.answer, required: true }),
      },
    },
  } as const;
};

export const sets = {
  en: setsIn({
    photo: 'Photo',
    email: 'Email address',
    phone: 'Phone number',
    phoneHint: 'Start with + and the country code, so people abroad can call too.',
    address: 'Address',
    name: 'Name',
    blogPost: {
      label: 'Blog',
      about: 'Posts, with the newest first',
      title: 'Title',
      date: 'Date',
      text: 'Text',
      author: 'Written by',
    },
    product: {
      label: 'Products',
      about: 'What you sell',
      price: 'Price',
      priceHint: 'Leave it empty when the price is on request.',
      text: 'Description',
      brand: 'Brand',
      availability: 'Can people buy it now?',
      inStock: 'In stock',
      soldOut: 'Sold out',
      onOrder: 'Can be ordered',
    },
    event: {
      label: 'Events',
      about: 'What is on, with the first one at the top',
      start: 'Starts',
      end: 'Ends',
      place: 'Place',
      placeHint: 'The name of the building or the park.',
      text: 'Description',
      price: 'Price of a ticket',
      tickets: 'Link to buy tickets',
      status: 'Has something changed?',
      statusHint: 'Leave this empty when it goes on as planned.',
      cancelled: 'Cancelled',
      postponed: 'Postponed',
    },
    teamMember: { label: 'Team', about: 'The people visitors can meet', role: 'What they do', text: 'About them' },
    location: { label: 'Locations', about: 'Shops or offices', hours: 'Opening hours', map: 'Link to the map' },
    faq: { label: 'Questions', about: 'Questions people often ask', question: 'Question', answer: 'Answer' },
  }),
  nl: setsIn({
    photo: 'Foto',
    email: 'E-mailadres',
    phone: 'Telefoonnummer',
    phoneHint: 'Begin met + en het landnummer, dan kunnen mensen uit het buitenland ook bellen.',
    address: 'Adres',
    name: 'Naam',
    blogPost: {
      label: 'Blog',
      about: 'Berichten, met het nieuwste bovenaan',
      title: 'Titel',
      date: 'Datum',
      text: 'Tekst',
      author: 'Geschreven door',
    },
    product: {
      label: 'Producten',
      about: 'Wat je verkoopt',
      price: 'Prijs',
      priceHint: 'Laat dit leeg als de prijs op aanvraag is.',
      text: 'Beschrijving',
      brand: 'Merk',
      availability: 'Is het nu te koop?',
      inStock: 'Op voorraad',
      soldOut: 'Uitverkocht',
      onOrder: 'Te bestellen',
    },
    event: {
      label: 'Agenda',
      about: 'Wat er te doen is, met het eerste bovenaan',
      start: 'Begint',
      end: 'Eindigt',
      place: 'Plaats',
      placeHint: 'De naam van het gebouw of het park.',
      text: 'Beschrijving',
      price: 'Prijs van een kaartje',
      tickets: 'Link om kaartjes te kopen',
      status: 'Is er iets veranderd?',
      statusHint: 'Laat dit leeg als het gewoon doorgaat.',
      cancelled: 'Afgelast',
      postponed: 'Uitgesteld',
    },
    teamMember: { label: 'Team', about: 'De mensen die bezoekers kunnen ontmoeten', role: 'Functie', text: 'Over deze persoon' },
    location: { label: 'Locaties', about: 'Winkels of kantoren', hours: 'Openingstijden', map: 'Link naar de kaart' },
    faq: { label: 'Vragen', about: 'Vragen die vaak gesteld worden', question: 'Vraag', answer: 'Antwoord' },
  }),
};
