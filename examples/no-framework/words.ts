/** The words of the website itself. What an editor writes comes from Lampion. */
const en = {
  pages: { home: 'Home', repairs: 'Repairs', about: 'About us', contact: 'Contact', bikesPage: 'Bikes', newsPage: 'News' },
  club: 'Club',
  menu: 'Main',
  languages: 'Languages',
  missing: 'This page isn’t on the website',
  nothing: 'Nothing here right now.',
  prices: 'What it costs',
  reviews: 'What customers say',
  hours: 'Opening hours',
  write: 'Write to us',
  times: (from: string, to: string) => `${from} to ${to}`,
  closed: 'closed',
  search: { label: 'Search', none: 'Nothing found. Try another word.', failed: 'Searching doesn’t work right now.', count: { one: 'page found', other: 'pages found' } },
  leaflet: 'Leaflet',
};
const nl: typeof en = {
  pages: { home: 'Home', repairs: 'Reparaties', about: 'Over ons', contact: 'Contact', bikesPage: 'Fietsen', newsPage: 'Nieuws' },
  club: 'Club',
  menu: 'Hoofdmenu',
  languages: 'Talen',
  missing: 'Deze pagina staat niet op de website',
  nothing: 'Hier staat nu niets.',
  prices: 'Wat het kost',
  reviews: 'Wat klanten zeggen',
  hours: 'Openingstijden',
  write: 'Schrijf ons',
  times: (from, to) => `${from} tot ${to}`,
  closed: 'gesloten',
  search: { label: 'Zoeken', none: 'Niets gevonden. Probeer een ander woord.', failed: 'Zoeken lukt nu even niet.', count: { one: 'pagina gevonden', other: 'pagina’s gevonden' } },
  leaflet: 'Folder',
};
export const wordsIn = (language: string): typeof en => (language === 'nl' ? nl : en);
