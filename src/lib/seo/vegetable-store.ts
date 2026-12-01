import { absoluteUrl, STORE_INFO } from '$lib/seo/site';
import { DEFAULT_SETTINGS, schemaOpeningHours, type PublicSiteSettings } from '$lib/site-settings';

const VEGETABLE_STORE_PATH = '/legume-proaspete-cluj-napoca';
export const VEGETABLE_STORE_PAGE_URL = absoluteUrl(VEGETABLE_STORE_PATH);
export const VEGETABLE_STORE_TITLE = `Legume proaspete în Cluj-Napoca | ${STORE_INFO.name}`;
export const VEGETABLE_STORE_DESCRIPTION =
  'Comandă legume proaspete în Cluj-Napoca. Produse de sezon și opțiuni locale, cu ridicare de la rulota DeSaga.';

export const VEGETABLE_CATEGORIES = [
  'roșii',
  'castraveți',
  'cartofi',
  'ceapă',
  'morcovi',
  'ardei',
  'varză',
  'legume de sezon',
];

export const CLUJ_NEIGHBORHOODS = [
  'Gheorgheni',
  'Mărăști',
  'Mănăștur',
  'Zorilor',
  'Bună Ziua',
  'Între Lacuri',
  'Grigorescu',
];

export const VEGETABLE_STORE_FAQ = [
  {
    question: 'Livrați legume în Cluj-Napoca?',
    answer:
      'Comenzile de pe website se ridică de la rulota DeSaga din Strada Constantin Brâncuși 153, cu plata în numerar la ridicare.',
  },
  {
    question: 'Ce legume sunt disponibile astăzi?',
    answer:
      'Catalogul afișează produsele disponibile, iar stocul final este confirmat când pregătim comanda.',
  },
  {
    question: 'Legumele sunt locale?',
    answer:
      'DeSaga cu Legume prioritizează produsele locale și de sezon atunci când sunt disponibile, cu accent pe legume proaspete pentru clienții din Cluj.',
  },
  {
    question: 'Pot comanda online?',
    answer:
      'Da. Poți vedea produsele online, le poți adăuga în coș și poți trimite comanda pentru confirmare.',
  },
  {
    question: 'Din ce zone din Cluj-Napoca veniți clienți?',
    answer:
      'La rulotă vin clienți din Gheorgheni, Mărăști, Mănăștur, Zorilor, Bună Ziua, Între Lacuri, Grigorescu și alte cartiere.',
  },
];

export function getVegetableStoreSchema(
  settings: Pick<PublicSiteSettings, 'phone' | 'hours' | 'facebookUrl' | 'instagramUrl'> = DEFAULT_SETTINGS
) {
  return {
    '@context': 'https://schema.org',
    '@type': 'GroceryStore',
    name: STORE_INFO.name,
    description: VEGETABLE_STORE_DESCRIPTION,
    url: VEGETABLE_STORE_PAGE_URL,
    telephone: settings.phone,
    address: {
      '@type': 'PostalAddress',
      streetAddress: STORE_INFO.address.streetAddress,
      addressLocality: STORE_INFO.address.addressLocality,
      postalCode: STORE_INFO.address.postalCode,
      addressCountry: STORE_INFO.address.addressCountry,
    },
    areaServed: [
      {
        '@type': 'City',
        name: 'Cluj-Napoca',
      },
    ],
    openingHours: schemaOpeningHours(settings.hours),
    sameAs: [settings.facebookUrl, settings.instagramUrl].filter(Boolean),
    makesOffer: VEGETABLE_CATEGORIES.map((category) => ({
      '@type': 'Offer',
      itemOffered: {
        '@type': 'Product',
        name: category,
      },
      areaServed: 'Cluj-Napoca',
    })),
  };
}
