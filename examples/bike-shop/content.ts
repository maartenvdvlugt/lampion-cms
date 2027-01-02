/** What is on the example website when you start it. */
import type { Changes, Image } from '@lampion-cms/core';

const photo = (name: string, alt: string): Image => ({
  source: 'address',
  address: `/photos/${name}.svg`,
  alt,
  decorative: false,
  width: 900,
  height: 600,
});
const from = (opens: string, closes: string) => [{ from: opens, to: closes }];

export const content: Record<string, Changes> = {
  home: {
    searchTitle: 'Kade Cycles: bike repairs in Oudewaard',
    description: 'Bike repairs on the Molenkade. Most bikes are fixed the same day, and you don’t need an appointment.',
    fields: {
      notice: '',
      heading: 'Bring it in by ten, ride it home by five',
      text: 'Flat tyre, loose chain or brakes that squeal? We fix most bikes the same day.\n\nNo appointment needed. Just walk in.',
      photo: photo('canal', 'A red bike beside the canal at sunset'),
    },
  },
  repairs: {
    description: 'See what a bike repair costs at Kade Cycles, from a flat tyre to a full check-up.',
    fields: {
      heading: 'Repairs and prices',
      text: 'We tell you the price before we start. If we find something else, we call you first.',
      prices: [
        { id: 'tyre', name: 'Fix a flat tyre', price: '€16' },
        { id: 'brakes', name: 'Adjust brakes', price: '€20' },
        { id: 'chain', name: 'New chain', price: '€38' },
        { id: 'check', name: 'Full check-up', price: '€65' },
      ],
      photo: photo('bench', 'A bike on the workbench with tools behind it'),
    },
  },
  contact: {
    description: 'Opening hours, address and phone number of Kade Cycles in Oudewaard.',
    fields: {
      heading: 'Come by the workshop',
      hours: {
        monday: [],
        tuesday: from('09:00', '17:30'),
        wednesday: from('09:00', '17:30'),
        thursday: from('09:00', '17:30'),
        friday: from('09:00', '17:30'),
        saturday: from('10:00', '16:00'),
        sunday: [],
      },
      phone: '555 0142',
      email: 'hello@kadecycles.example',
      address: { street: 'Molenkade 12', postalCode: '', city: 'Oudewaard', region: '', country: '' },
      photo: photo('shop', 'The front of our shop with a bike outside'),
    },
  },
  about: {
    description: 'How two brothers and a box of tools became the bike shop of Oudewaard.',
    fields: {
      heading: 'Two brothers and a box of tools',
      text: [
        {
          id: 'story',
          type: 'text',
          parts: [
            { type: 'paragraph', text: [{ text: 'We started in 1987, in our father’s shed. Since 1994 you find us on the ' }, { text: 'Molenkade', link: '/contact' }, { text: '.' }] },
            { type: 'heading', level: 2, text: [{ text: 'What we care about' }] },
            {
              type: 'list',
              style: 'bullet',
              items: [
                { text: [{ text: 'Repairing first', bold: true }, { text: ', selling second' }] },
                { text: [{ text: 'A clear price before we start' }] },
              ],
            },
          ],
        },
        { id: 'customer', type: 'quote', text: 'They fixed my bike while I had a coffee next door.', source: 'Anna, customer' },
        { id: 'visit', type: 'button', label: 'See our prices', link: '/repairs' },
      ],
      photo: photo('bench', 'A bike on the workbench with tools behind it'),
    },
  },
  newsPage: {
    description: 'News from the Kade Cycles workshop.',
    fields: { heading: 'From the workshop' },
  },
  bikesPage: {
    description: 'Second-hand bikes from Kade Cycles, checked in our own workshop.',
    fields: { heading: 'Bikes for sale', text: 'Every bike is checked and comes with six months of warranty.' },
  },
  clubPage: {
    fields: { heading: 'Welcome, riders', text: 'These are the routes of our riding club. Please keep them between us.' },
  },
};

const text = (...paragraphs: string[]) => [
  { id: 'text', type: 'text', parts: paragraphs.map((words) => ({ type: 'paragraph', text: [{ text: words }] })) },
];

/** What is in the lists, by type. Without `draft: true`, it is on the website. */
export const items: Record<string, (Changes & { id: string; draft?: true })[]> = {
  news: [
    {
      id: 'winter-check',
      title: 'Winter check for twenty euros',
      description: 'In January we check your brakes, lights and chain for twenty euros.',
      fields: {
        date: '2026-12-20',
        topic: 'workshop',
        text: text('Salt and rain are hard on a bike. In January we check your brakes, lights and chain for €20.', 'You can wait for it. It takes about half an hour.'),
        photo: photo('bench', 'A bike on the workbench with tools behind it'),
      },
    },
    {
      id: 'sunday-ride',
      title: 'First Sunday ride of the year',
      description: 'Ride along the canal with us on 10 January. Everyone can join.',
      fields: {
        date: '2026-12-28',
        topic: 'rides',
        text: text('On 10 January we ride 30 kilometres along the canal. We leave from the shop at ten.'),
        photo: photo('canal', 'A red bike beside the canal at sunset'),
        // The last one isn't on the website yet, so visitors don't see that it was chosen.
        related: [{ type: 'repairs', id: 'repairs' }, { type: 'news', id: 'winter-check' }, { type: 'news', id: 'new-colleague' }],
      },
    },
    { id: 'new-colleague', title: 'A new face in the workshop', draft: true, fields: { text: text('From February, Sam helps us on Saturdays.') } },
  ],
  bikes: [
    { id: 'city-bike', title: 'City bike, blue', fields: { price: { amount: 245, currency: 'EUR' }, text: text('Seven gears, new tyres.'), extras: ['lights', 'lock'], photo: photo('bench', 'A blue city bike on the workbench') } },
    { id: 'tourer', title: 'Touring bike, red', fields: { price: { amount: 480, currency: 'EUR' }, text: text('Made for long trips, with front and back racks.'), photo: photo('canal', 'A red touring bike beside the canal') } },
    { id: 'kids-bike', title: 'Kids’ bike, 20 inch', fields: { price: { amount: 95, currency: 'EUR' }, text: text('For about six to nine years old.') } },
  ],
  reviews: [
    { id: 'anna', title: 'Anna', fields: { text: 'They fixed my bike while I had a coffee next door.' } },
    { id: 'joost', title: 'Joost', fields: { text: 'A clear price, and ready the same day.' } },
  ],
  clubRides: [
    { id: 'dyke-route', title: 'Along the old dyke', fields: { distance: 42, text: text('We meet at the gate behind the mill. The code is 1882.') } },
    { id: 'night-ride', title: 'Night ride', draft: true, fields: { distance: 20, text: text('Bring good lights.') } },
  ],
};
/** Orders made by hand. */
export const orders: Record<string, string[]> = { bikes: ['tourer', 'city-bike', 'kids-bike'] };

/**
 * In Dutch, by the place where it belongs. Not everything is translated, so the admin has
 * something to show: the photo on the contact page isn't, and "About us" isn't at all.
 */
export const dutch: Record<string, { slug?: string; values: Record<string, unknown> }> = {
  home: {
    values: {
      title: 'Home',
      searchTitle: 'Kade Cycles: fietsreparaties in Oudewaard',
      description: 'Fietsreparaties aan de Molenkade. De meeste fietsen zijn dezelfde dag klaar, en je hebt geen afspraak nodig.',
      'fields.heading': 'Voor tienen gebracht, om vijf uur weer op de fiets',
      'fields.text': 'Lekke band, losse ketting of piepende remmen? De meeste fietsen maken we dezelfde dag.\n\nEen afspraak is niet nodig. Loop gewoon binnen.',
      'fields.photo.alt': 'Een rode fiets langs de gracht bij zonsondergang',
    },
  },
  repairs: {
    values: {
      title: 'Reparaties',
      description: 'Bekijk wat een fietsreparatie kost bij Kade Cycles, van een lekke band tot een grote beurt.',
      'fields.heading': 'Reparaties en prijzen',
      'fields.text': 'We noemen de prijs voordat we beginnen. Vinden we nog iets anders, dan bellen we je eerst.',
      'fields.prices.tyre.name': 'Lekke band plakken',
      'fields.prices.tyre.price': '€ 16',
      'fields.prices.brakes.name': 'Remmen afstellen',
      'fields.prices.brakes.price': '€ 20',
      'fields.prices.chain.name': 'Nieuwe ketting',
      'fields.prices.chain.price': '€ 38',
      'fields.prices.check.name': 'Grote beurt',
      'fields.prices.check.price': '€ 65',
      'fields.photo.alt': 'Een fiets op de werkbank met gereedschap erachter',
    },
  },
  contact: {
    values: {
      title: 'Contact',
      description: 'Openingstijden, adres en telefoonnummer van Kade Cycles in Oudewaard.',
      'fields.heading': 'Kom langs in de werkplaats',
    },
  },
  newsPage: {
    values: { title: 'Nieuws', description: 'Nieuws uit de werkplaats van Kade Cycles.', 'fields.heading': 'Uit de werkplaats' },
  },
  'sunday-ride': {
    slug: 'eerste-zondagsrit-van-het-jaar',
    values: {
      title: 'Eerste zondagsrit van het jaar',
      description: 'Fiets op 10 januari met ons mee langs het kanaal. Iedereen kan mee.',
      'fields.text': text('Op 10 januari fietsen we 30 kilometer langs het kanaal. We vertrekken om tien uur bij de winkel.'),
      'fields.photo.alt': 'Een rode fiets langs de gracht bij zonsondergang',
    },
  },
};
