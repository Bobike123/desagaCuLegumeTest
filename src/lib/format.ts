export type ProductMeasureUnit = 'PER_KG' | 'PER_BUC';
export type ProductPromotionLabel = 'NONE' | 'NOU' | 'PROMOTIE' | 'NOU_PROMOTIE';

const PRODUCT_MEASURE_UNIT_LABELS: Record<ProductMeasureUnit, string> = {
  PER_KG: 'per kg',
  PER_BUC: 'pe buc.',
};

const PRODUCT_MEASURE_UNIT_SUFFIXES: Record<ProductMeasureUnit, string> = {
  PER_KG: 'kg',
  PER_BUC: 'buc.',
};

const PRODUCT_PROMOTION_LABELS: Record<ProductPromotionLabel, string> = {
  NONE: 'Fără promoție',
  NOU: 'NOU',
  PROMOTIE: 'PROMOȚIE',
  NOU_PROMOTIE: 'NOU + PROMOȚIE',
};

export function normalizeProductMeasureUnit(value: unknown): ProductMeasureUnit {
  const normalized = String(value ?? '')
    .trim()
    .toUpperCase()
    .replace(/[\s-]+/g, '_');

  if (normalized === 'PER_BUC' || normalized === 'BUC' || normalized === 'BUCATA' || normalized === 'PE_BUCATA') {
    return 'PER_BUC';
  }

  return 'PER_KG';
}

export function productMeasureUnitLabel(value: unknown): string {
  return PRODUCT_MEASURE_UNIT_LABELS[normalizeProductMeasureUnit(value)];
}

export function productMeasureUnitSuffix(value: unknown): string {
  return PRODUCT_MEASURE_UNIT_SUFFIXES[normalizeProductMeasureUnit(value)];
}

export function normalizeProductPromotionLabel(value: unknown): ProductPromotionLabel {
  const normalized = String(value ?? '')
    .trim()
    .toUpperCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[\s-]+/g, '_');

  if (normalized === 'NOU') return 'NOU';
  if (normalized === 'PROMOTIE' || normalized === 'PROMO' || normalized === 'REDUCERE') return 'PROMOTIE';
  if (
    normalized === 'BOTH' ||
    normalized === 'AMBELE' ||
    normalized === 'NOU_PROMOTIE' ||
    normalized === 'NOU_SI_PROMOTIE' ||
    normalized === 'NOU_PROMO'
  ) {
    return 'NOU_PROMOTIE';
  }

  return 'NONE';
}

export function productPromotionLabel(value: unknown): string {
  return PRODUCT_PROMOTION_LABELS[normalizeProductPromotionLabel(value)];
}

export function productPromotionBadges(value: unknown): string[] {
  const normalized = normalizeProductPromotionLabel(value);
  if (normalized === 'NOU') return ['NOU'];
  if (normalized === 'PROMOTIE') return ['PROMOȚIE'];
  if (normalized === 'NOU_PROMOTIE') return ['NOU', 'PROMOȚIE'];
  return [];
}

export function isPromotedProduct(value: unknown): boolean {
  return normalizeProductPromotionLabel(value) !== 'NONE';
}

const amountFormat = new Intl.NumberFormat('ro-RO', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/** 1234.5 -> "1.234,50" */
export function formatAmount(value: number | string | null | undefined): string {
  return amountFormat.format(Number(value ?? 0));
}

export function currencyLabel(currency = 'RON'): string {
  return !currency || currency === 'RON' ? 'lei' : currency;
}

export function formatMoney(value: number, currency = 'RON'): string {
  return `${formatAmount(value)} ${currencyLabel(currency)}`;
}

/** Romanian plurals: 1 produs, 2 produse, 20 de produse, 101 produse. */
export function formatCount(count: number, one: string, many: string): string {
  if (count === 1) return `1 ${one}`;
  const rest = count % 100;
  const needsDe = count !== 0 && (rest === 0 || rest >= 20);
  return `${count} ${needsDe ? 'de ' : ''}${many}`;
}

export function formatProductPrice(value: number, currency = 'RON', measureUnit: unknown = 'PER_KG'): string {
  return `${formatMoney(value, currency)} / ${productMeasureUnitSuffix(measureUnit)}`;
}

export function formatDate(value: string | null | undefined, fallback = 'Dată indisponibilă'): string {
  if (!value) return fallback;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return fallback;
  return date.toLocaleString('ro-RO', { dateStyle: 'medium', timeStyle: 'short' });
}

const STATUS_LABELS: Record<string, string> = {
  PLACED: 'Plasată',
  PENDING: 'În așteptare',
  PAID: 'Plătită',
  PROCESSING: 'În pregătire',
  SHIPPED: 'Expediată',
  // shortcut: pickup-only wording (matches admin/comenzi); branch on delivery method when address delivery ships.
  DELIVERED: 'Ridicată',
  COMPLETED: 'Finalizată',
  CANCELLED: 'Anulată',
  REFUNDED: 'Rambursată',
  UNFULFILLED: 'Nepregătită',
  FULFILLED: 'Ridicată',
  OPEN: 'Deschisă',
  CLOSED: 'Închisă',
  ARCHIVED: 'Arhivată',
};

export function statusLabel(value: string | null | undefined): string {
  const normalized = String(value ?? '').trim().toUpperCase();
  return STATUS_LABELS[normalized] ?? normalized.replaceAll('_', ' ');
}
