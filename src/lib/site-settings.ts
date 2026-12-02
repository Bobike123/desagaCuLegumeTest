/**
 * Everything the admin can change from /admin/setari without a deploy.
 * The defaults are the values in force on 30.11.2026, so the site stays
 * correct even before the `site_settings` migration is applied.
 */
export type DayHours = { open: string; close: string } | null;

export type SiteSettings = {
  /** Monday first; null = closed. */
  hours: DayHours[];
  contactEmail: string;
  /** Display form, e.g. "+40 729 969 822". */
  phone: string;
  /** Closure / holiday banner; empty = hidden. */
  announcement: string;
  /** false = customers see "în stoc" instead of the number. */
  showStockQuantity: boolean;
  orderRecipients: string[];
  hambarUrl: string;
  /** Customers see the Hambar button only when this is on and the URL is set. */
  hambarVisible: boolean;
  /** Own delivery, cash to the driver. Prototype: saved only, checkout is still pickup-only. */
  ownDelivery: boolean;
  /** Lei. */
  deliveryFee: number;
  /** Lei; delivery is free from this order total. */
  freeDeliveryFrom: number;
  deliveryAreas: string;
  facebookUrl: string;
  instagramUrl: string;
  /** Top-bar link to the partner site; empty URL = hidden. */
  partnerUrl: string;
  partnerLabel: string;
  footerTagline: string;
  /** Orders still "Nouă" after this many hours are flagged in admin. */
  orderResponseHours: number;
};

export type PublicSiteSettings = Omit<SiteSettings, 'orderRecipients'>;

const WEEKDAY: DayHours = { open: '10:00', close: '17:30' };

export const DEFAULT_SETTINGS: SiteSettings = {
  hours: [WEEKDAY, WEEKDAY, WEEKDAY, WEEKDAY, WEEKDAY, { open: '10:00', close: '14:00' }, null],
  contactEmail: 'desagaculegume@gmail.com',
  phone: '+40 729 969 822',
  announcement: '',
  showStockQuantity: false,
  // This module ships to the browser: private default recipients live in server/site-settings.
  orderRecipients: ['desagaculegume@gmail.com'],
  hambarUrl: '',
  hambarVisible: false,
  ownDelivery: false,
  // The amounts place_order charges today (20260620_guest_checkout.sql).
  deliveryFee: 20,
  freeDeliveryFrom: 150,
  deliveryAreas: '',
  facebookUrl: 'https://www.facebook.com/desagaculegume/',
  instagramUrl: 'https://www.instagram.com/desaga_cu_legume/',
  partnerUrl: 'https://tinutulflutureluialbastru.ro/',
  partnerLabel: 'Ținutul Fluturelui Albastru',
  footerTagline: 'Legume locale, produse de sezon și bunătăți la borcan, direct de la rulota DeSaga din Cluj-Napoca.',
  orderResponseHours: 24,
};

const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;
export const EMAIL_PATTERN = /^[^\s@<>"',;]+@[^\s@<>"',;]+\.[^\s@<>"',;]+$/;

export function isValidDayHours(value: unknown): value is DayHours {
  if (value === null) return true;
  const day = value as { open?: unknown; close?: unknown };
  return (
    typeof day === 'object' &&
    typeof day.open === 'string' &&
    typeof day.close === 'string' &&
    TIME.test(day.open) &&
    TIME.test(day.close) &&
    day.open < day.close
  );
}

export const MAX_LEI = 10000;
export const DESAGA_HAMBAR_URL = 'https://hambar.ro/producator/desaga-culegume';

const isHttpUrl =(value: string) => /^https?:\/\/\S+$/i.test(value);

/** Merges a stored row over the defaults, dropping anything malformed. */
export function normalizeSettings(raw: unknown): SiteSettings {
  const source = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const text = (key: keyof SiteSettings, allowEmpty: boolean) => {
    const value = source[key];
    const fallback = DEFAULT_SETTINGS[key] as string;
    if (typeof value !== 'string') return fallback;
    return value.trim() || (allowEmpty ? '' : fallback);
  };
  const url = (key: keyof SiteSettings) => {
    const value = text(key, true);
    return value === '' || isHttpUrl(value) ? value : (DEFAULT_SETTINGS[key] as string);
  };
  const hours = source.hours;
  const recipients = Array.isArray(source.orderRecipients)
    ? source.orderRecipients.filter((v): v is string => typeof v === 'string' && EMAIL_PATTERN.test(v))
    : [];
  const responseHours = Number(source.orderResponseHours);
  const lei = (key: 'deliveryFee' | 'freeDeliveryFrom') => {
    const value = source[key];
    return typeof value === 'number' && value >= 0 && value <= MAX_LEI ? value : DEFAULT_SETTINGS[key];
  };

  return {
    hours:
      Array.isArray(hours) && hours.length === 7 && hours.every(isValidDayHours)
        ? (hours as DayHours[])
        : DEFAULT_SETTINGS.hours,
    contactEmail: text('contactEmail', false),
    phone: text('phone', false),
    announcement: text('announcement', true),
    showStockQuantity: source.showStockQuantity === true,
    orderRecipients: recipients.length ? recipients : DEFAULT_SETTINGS.orderRecipients,
    hambarUrl: url('hambarUrl'),
    hambarVisible: source.hambarVisible === true,
    ownDelivery: source.ownDelivery === true,
    deliveryFee: lei('deliveryFee'),
    freeDeliveryFrom: lei('freeDeliveryFrom'),
    deliveryAreas: text('deliveryAreas', true),
    facebookUrl: url('facebookUrl'),
    instagramUrl: url('instagramUrl'),
    partnerUrl: url('partnerUrl'),
    partnerLabel: text('partnerLabel', false),
    footerTagline: text('footerTagline', false),
    orderResponseHours:
      Number.isInteger(responseHours) && responseHours >= 1 && responseHours <= 168
        ? responseHours
        : DEFAULT_SETTINGS.orderResponseHours,
  };
}

export function publicSettings(settings: SiteSettings): PublicSiteSettings {
  const { orderRecipients: _private, ...rest } = settings;
  return rest;
}

const SHORT_DAYS = ['L', 'Ma', 'Mi', 'J', 'V', 'S', 'D'];
const SCHEMA_DAYS = ['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'];

const clock = (time: string) => time.replace(/^0/, '');

/** Consecutive days with the same hours collapse into one range. */
function groupDays(hours: DayHours[]) {
  const groups: { from: number; to: number; day: DayHours }[] = [];
  hours.forEach((day, index) => {
    const last = groups[groups.length - 1];
    if (last && last.day?.open === day?.open && last.day?.close === day?.close) last.to = index;
    else groups.push({ from: index, to: index, day });
  });
  return groups;
}

/** "L–V 10:00–17:30, S 10:00–14:00, D închis" */
export function formatSchedule(hours: DayHours[]) {
  return groupDays(hours)
    .map(({ from, to, day }) => {
      const days = from === to ? SHORT_DAYS[from] : `${SHORT_DAYS[from]}–${SHORT_DAYS[to]}`;
      return day ? `${days} ${clock(day.open)}–${clock(day.close)}` : `${days} închis`;
    })
    .join(', ');
}

/** schema.org openingHours; closed days are left out. */
export function schemaOpeningHours(hours: DayHours[]) {
  return groupDays(hours)
    .filter((group) => group.day)
    .map(({ from, to, day }) => {
      const days = from === to ? SCHEMA_DAYS[from] : `${SCHEMA_DAYS[from]}-${SCHEMA_DAYS[to]}`;
      return `${days} ${day!.open}-${day!.close}`;
    });
}

/** An order nobody confirmed in time, or confirmed but never handed over. */
export function isOrderOverdue(status: string, createdAt: string, responseHours: number, now = Date.now()) {
  // shortcut: fixed 7 days from creation for confirmed orders, make it a setting if pickups are booked further ahead.
  const limitHours =
    status === 'PROCESSING' ? 7 * 24 : ['PENDING', 'PLACED', 'PAID'].includes(status) ? responseHours : Infinity;
  return now - Date.parse(createdAt) > limitHours * 3_600_000;
}

export function phoneHref(phone: string) {
  const digits = phone.replace(/[^\d+]/g, '');
  return `tel:${digits.startsWith('0') ? `+4${digits}` : digits}`;
}
