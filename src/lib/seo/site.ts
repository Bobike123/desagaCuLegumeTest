const SITE_URL = 'https://desagaculegume.ro';

/** Legal identity, shown in the footer and in the legal documents. */
export const COMPANY = {
  name: 'DESAGA CU LEGUME S.R.L.',
  registeredOffice: 'Sat Jucu de Mijloc, Comuna Jucu, nr. 217B, județ Cluj, România',
  tradeRegisterNumber: 'J12/3492/04.09.2019',
  euid: 'ROONRC.J12/3492/2019',
  taxId: '41600010',
};

export const STORE_INFO = {
  name: 'DeSaga cu Legume',
  phone: '+40 729 969 822',
  phoneHref: 'tel:+40729969822',
  address: {
    streetAddress: 'Strada Constantin Brâncuși 153',
    addressLocality: 'Cluj-Napoca',
    postalCode: '400458',
    addressCountry: 'RO',
  },
  facebook: 'https://www.facebook.com/desagaculegume/',
  instagram: 'https://www.instagram.com/desaga_cu_legume/',
};

export const PUBLIC_SITEMAP_PATHS = [
  '/',
  '/produse',
  '/produse/legume',
  '/produse/fructe',
  '/produse/la-borcan',
  '/horeca',
  '/despre-noi',
  '/contact',
  '/evenimente',
  '/legal',
  '/politica-de-confidentialitate',
  '/politica-cookies',
  '/termeni-si-conditii',
  '/livrare-ridicare',
  '/retururi-rambursari-reclamatii',
  '/informatii-companie',
  '/calitate-produse',
  '/legume-proaspete-cluj-napoca',
] as const;

export function absoluteUrl(path = '/') {
  const base = SITE_URL.replace(/\/+$/, '');
  return `${base}${path.startsWith('/') ? path : `/${path}`}`;
}
