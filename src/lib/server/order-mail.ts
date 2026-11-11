import { env } from '$env/dynamic/private';
import { DESAGA_LOCATION_NAME } from '$lib/location';
import { STORE_INFO } from '$lib/seo/site';
import { escapeHtml } from '$lib/server/security-helpers';

// Same Brevo variables as the newsletter branch, so one Vercel config serves
// both. Read lazily via $env/dynamic/private: the app runs without them.
const BREVO_SEND_URL = 'https://api.brevo.com/v3/smtp/email';
const FETCH_TIMEOUT_MS = 5000; // the customer is waiting on checkout
const ORDER_RECIPIENTS = ['desagaculegume@gmail.com', 'claudiuispas563@gmail.com'];

export type OrderMailItem = {
  product_name: string;
  quantity: number | string;
  unit_price: number | string;
  line_total: number | string;
};

export type OrderMailData = {
  orderNumber: string;
  total: number;
  currency: string;
  fullName: string;
  phone: string;
  email: string;
  message: string;
  items: OrderMailItem[];
};

const GREEN = '#2f6f3e';
const font = "font-family:Arial,Helvetica,sans-serif;";

// Email clients ignore <style>/classes, so everything is inline.
function card(title: string, body: string) {
  return `<tr><td style="padding:0 24px 16px"><table width="100%" cellpadding="0" cellspacing="0" style="background:#f6f8f4;border-radius:10px"><tr><td style="padding:16px 18px;${font}font-size:15px;line-height:1.6;color:#222">
<div style="font-size:12px;letter-spacing:.08em;text-transform:uppercase;color:${GREEN};font-weight:bold;margin-bottom:6px">${title}</div>${body}</td></tr></table></td></tr>`;
}

export function buildOrderMail(order: OrderMailData) {
  const money = (value: number | string) => `${Number(value).toFixed(2)} ${escapeHtml(order.currency)}`;
  const cell = `padding:10px 8px;border-bottom:1px solid #e3e8df;${font}font-size:14px;color:#222;`;
  const rows = order.items
    .map(
      (item) =>
        `<tr><td style="${cell}">${escapeHtml(item.product_name)}</td><td style="${cell}text-align:center">${escapeHtml(item.quantity)}</td><td style="${cell}text-align:right;white-space:nowrap">${money(item.unit_price)}</td><td style="${cell}text-align:right;white-space:nowrap"><b>${money(item.line_total)}</b></td></tr>`
    )
    .join('');
  const th = `padding:8px;${font}font-size:12px;color:#666;text-transform:uppercase;border-bottom:2px solid ${GREEN};`;
  const phoneHref = order.phone.replace(/[^\d+]/g, '');
  const { streetAddress, postalCode, addressLocality } = STORE_INFO.address;

  const client =
    `<b style="font-size:17px">${escapeHtml(order.fullName)}</b><br>` +
    `Telefon: <a href="tel:${escapeHtml(phoneHref)}" style="color:${GREEN};font-weight:bold">${escapeHtml(order.phone)}</a><br>` +
    (order.email
      ? `Email: <a href="mailto:${escapeHtml(order.email)}" style="color:${GREEN}">${escapeHtml(order.email)}</a>`
      : 'Email: -');
  const pickup =
    `<b>Ridicare personală</b> la ${escapeHtml(DESAGA_LOCATION_NAME)}<br>` +
    `${escapeHtml(streetAddress)}, ${escapeHtml(postalCode)} ${escapeHtml(addressLocality)}<br>` +
    `Plată: <b>cash la ridicare</b>`;

  return {
    subject: `Comandă nouă ${order.orderNumber} – ${order.fullName} (${Number(order.total).toFixed(2)} ${order.currency})`,
    htmlContent: `<!doctype html><html><body style="margin:0;padding:16px;background:#e9eee6">
<table width="100%" cellpadding="0" cellspacing="0"><tr><td align="center">
<table width="600" cellpadding="0" cellspacing="0" style="max-width:600px;width:100%;background:#fff;border-radius:12px;overflow:hidden">
<tr><td style="background:${GREEN};padding:22px 24px;${font}color:#fff"><div style="font-size:13px;opacity:.85">${escapeHtml(STORE_INFO.name)}</div><div style="font-size:24px;font-weight:bold">Comandă nouă ${escapeHtml(order.orderNumber)}</div></td></tr>
<tr><td style="height:16px"></td></tr>
${card('Client', client)}
${card('Ridicare și plată', pickup)}
${order.message ? card('Mesajul clientului', escapeHtml(order.message).replace(/\n/g, '<br>')) : ''}
<tr><td style="padding:0 24px 8px"><table width="100%" cellpadding="0" cellspacing="0">
<tr><th style="${th}text-align:left">Produs</th><th style="${th}">Cant.</th><th style="${th}text-align:right">Preț</th><th style="${th}text-align:right">Total</th></tr>${rows}</table></td></tr>
<tr><td style="padding:8px 24px 24px;text-align:right;${font}font-size:20px;color:${GREEN}"><b>Total: ${money(order.total)}</b></td></tr>
</table></td></tr></table></body></html>`,
  };
}

/** Throws on failure; the caller must catch so a failed mail never fails the order. */
export async function sendOrderNotification(order: OrderMailData) {
  const apiKey = env.BREVO_API_KEY?.trim();
  const fromEmail = env.NEWSLETTER_FROM_EMAIL?.trim();
  if (!apiKey || !fromEmail) {
    throw new Error('BREVO_API_KEY / NEWSLETTER_FROM_EMAIL lipsesc.');
  }

  const { subject, htmlContent } = buildOrderMail(order);
  const response = await fetch(BREVO_SEND_URL, {
    method: 'POST',
    headers: { 'api-key': apiKey, 'content-type': 'application/json', accept: 'application/json' },
    body: JSON.stringify({
      sender: { name: env.NEWSLETTER_FROM_NAME?.trim() || 'DeSaga cu Legume', email: fromEmail },
      to: ORDER_RECIPIENTS.map((email) => ({ email })),
      subject,
      htmlContent,
    }),
    signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
  });

  if (!response.ok) {
    throw new Error(`Brevo ${response.status}: ${(await response.text().catch(() => '')).slice(0, 300)}`);
  }
}
