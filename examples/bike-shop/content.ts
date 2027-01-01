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
  newsPage: {
    description: 'News from the Kade Cycles workshop.',
    fields: { heading: 'From the workshop' },
  },
};
