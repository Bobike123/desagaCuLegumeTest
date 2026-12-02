import { describe, expect, it } from 'vitest';
import {
  DEFAULT_SETTINGS,
  formatSchedule,
  normalizeSettings,
  isOrderOverdue,
  phoneHref,
  publicSettings,
  schemaOpeningHours,
} from './site-settings';

describe('site settings', () => {
  it('formats the default week with Saturday and closed Sunday', () => {
    expect(formatSchedule(DEFAULT_SETTINGS.hours)).toBe('L–V 10:00–17:30, S 10:00–14:00, D închis');
    expect(schemaOpeningHours(DEFAULT_SETTINGS.hours)).toEqual(['Mo-Fr 10:00-17:30', 'Sa 10:00-14:00']);
  });

  it('does not merge days that are not consecutive', () => {
    const day = { open: '09:00', close: '12:00' };
    expect(formatSchedule([day, null, day, day, null, null, null])).toBe(
      'L 9:00–12:00, Ma închis, Mi–J 9:00–12:00, V–D închis'
    );
  });

  it('falls back to defaults for anything malformed', () => {
    const settings = normalizeSettings({
      hours: [{ open: '18:00', close: '09:00' }],
      contactEmail: '',
      hambarUrl: 'javascript:alert(1)',
      orderRecipients: ['nu e email'],
      orderResponseHours: 0,
      showStockQuantity: 'true',
    });
    expect(settings).toEqual(DEFAULT_SETTINGS);
  });

  it('keeps deliberately emptied optional values', () => {
    const settings = normalizeSettings({ partnerUrl: '', announcement: '  Închis 1 decembrie  ' });
    expect(settings.partnerUrl).toBe('');
    expect(settings.announcement).toBe('Închis 1 decembrie');
  });

  it('keeps delivery hidden by default and drops bad amounts', () => {
    expect(DEFAULT_SETTINGS).toMatchObject({ hambarVisible: false, ownDelivery: false, deliveryFee: 20, freeDeliveryFrom: 150 });
    const settings = normalizeSettings({ hambarVisible: 'true', deliveryFee: -5, freeDeliveryFrom: '0' });
    expect(settings).toMatchObject({ hambarVisible: false, deliveryFee: 20, freeDeliveryFrom: 150 });
    expect(normalizeSettings({ ownDelivery: true, deliveryFee: 0, freeDeliveryFrom: 99.5 })).toMatchObject({
      ownDelivery: true,
      deliveryFee: 0,
      freeDeliveryFrom: 99.5,
    });
  });

  it('never exposes order recipients publicly', () => {
    expect(publicSettings(DEFAULT_SETTINGS)).not.toHaveProperty('orderRecipients');
  });

  it('builds tel: links from local and international numbers', () => {
    expect(phoneHref('0729 969 822')).toBe('tel:+40729969822');
    expect(phoneHref('+40 729 969 822')).toBe('tel:+40729969822');
  });
});

describe('isOrderOverdue', () => {
  const now = Date.parse('2026-11-30T12:00:00Z');

  it('flags unconfirmed orders past the window and confirmed ones after a week', () => {
    expect(isOrderOverdue('PLACED', '2026-11-29T11:00:00Z', 24, now)).toBe(true);
    expect(isOrderOverdue('PLACED', '2026-11-30T09:00:00Z', 24, now)).toBe(false);
    expect(isOrderOverdue('PROCESSING', '2026-07-01T09:00:00Z', 24, now)).toBe(true);
    expect(isOrderOverdue('PROCESSING', '2026-11-28T09:00:00Z', 24, now)).toBe(false);
    expect(isOrderOverdue('DELIVERED', '2026-07-01T09:00:00Z', 24, now)).toBe(false);
  });
});
