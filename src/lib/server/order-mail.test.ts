import { describe, expect, it } from 'vitest';
import { buildOrderMail } from './order-mail';

describe('buildOrderMail', () => {
  it('escapes customer-supplied fields', () => {
    const { htmlContent, subject } = buildOrderMail({
      orderNumber: 'DS-1',
      total: 12,
      currency: 'RON',
      fullName: '<b>Ion</b>',
      phone: '0700',
      email: '',
      message: '<script>alert(1)</script>',
      items: [{ product_name: '<img src=x>', quantity: 2, unit_price: 5, line_total: 10 }],
    });

    expect(subject).toContain('Comandă nouă DS-1');
    expect(htmlContent).not.toContain('<script>');
    expect(htmlContent).not.toContain('<img src=x>');
    expect(htmlContent).not.toContain('<b>Ion</b>');
    expect(htmlContent).toContain('&lt;script&gt;');
    expect(htmlContent).toContain('12,00&nbsp;lei');
  });

  it('shows name, phone, products and pickup location', () => {
    const { htmlContent, subject } = buildOrderMail({
      orderNumber: 'DS-2',
      total: 25.5,
      currency: 'RON',
      fullName: 'Maria Pop',
      phone: '+40 729 969 822',
      email: 'maria@example.com',
      message: '',
      items: [{ product_name: 'Roșii', quantity: 3, unit_price: 8.5, line_total: 25.5 }],
    });

    expect(subject).toContain('Maria Pop');
    for (const text of ['Maria Pop', '+40 729 969 822', 'tel:+40729969822', 'Roșii', '× 3', '25,50&nbsp;lei', 'Total de plată', 'Rulota DeSaga', 'Cash la ridicare', '#DS-2'])
      expect(htmlContent).toContain(text);
    expect(htmlContent).not.toContain('>Mesaj<');
  });
});
