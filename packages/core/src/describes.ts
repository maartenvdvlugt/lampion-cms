import type { Field } from './fields.ts';

/**
 * What a type is about. Lampion then looks for fields with these names and kinds,
 * and leaves out what isn't there. Other fields don't matter.
 */
export const DESCRIBES = {
  blogPost: { date: 'date', photo: 'image', author: 'text' },
  product: { price: 'price', photo: 'image', brand: 'text', availability: 'choice' },
  event: {
    start: 'dateTime', end: 'dateTime', place: 'text', address: 'address', photo: 'image',
    price: 'price', tickets: 'link', status: 'choice',
  },
  teamMember: { role: 'text', photo: 'image', email: 'email', phone: 'phone' },
  location: { address: 'address', hours: 'openingHours', phone: 'phone', email: 'email', photo: 'image' },
} as const satisfies Record<string, Record<string, Field['kind']>>;
export type Describes = keyof typeof DESCRIBES;
