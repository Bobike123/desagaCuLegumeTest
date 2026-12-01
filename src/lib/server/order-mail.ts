import { env } from '$env/dynamic/private';
import { DESAGA_LOCATION_NAME } from '$lib/location';
import { currencyLabel, formatAmount } from '$lib/format';
import { absoluteUrl, STORE_INFO } from '$lib/seo/site';
import { escapeHtml } from '$lib/server/security-helpers';
import { getSiteSettings } from '$lib/server/site-settings';
import { phoneHref as toTelHref } from '$lib/site-settings';

// Same Brevo variables as the newsletter branch, so one Vercel config serves
// both. Read lazily via $env/dynamic/private: the app runs without them.
const BREVO_SEND_URL = 'https://api.brevo.com/v3/smtp/email';
const FETCH_TIMEOUT_MS = 5000; // the customer is waiting on checkout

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

// Email clients ignore stylesheets and CSS variables, so the site's tokens
// (src/lib/styles/global.css) are mirrored here as literals and inlined.
const C = {
  ink: '#1c1a17',
  ink2: '#55504a',
  ink3: '#6b6459',
  paper: '#faf7f1',
  paper2: '#f3eee4',
  surface: '#ffffff',
  line: '#e5ded0',
  lineStrong: '#cec4b0',
  tomato: '#e43c40', // graphic marks only (rule, footer edge), never text
  tomatoInk: '#b52a2f', // anything that carries a label
  slab: '#26231f',
};
const DISPLAY = "'Bricolage Grotesque','Source Sans 3',Arial,Helvetica,sans-serif";
const TEXT = "'Source Sans 3',Arial,Helvetica,sans-serif";

// One hairline-divided row, like the <dl> fact lists on the site.
function fact(label: string, value: string) {
  return `<tr><td width="110" valign="top" style="padding:10px 12px 10px 0;border-bottom:1px solid ${C.line};font-family:${DISPLAY};font-size:11px;font-weight:700;letter-spacing:.1em;text-transform:uppercase;color:${C.ink3}">${label}</td><td valign="top" style="padding:10px 0;border-bottom:1px solid ${C.line};font-family:${TEXT};font-size:16px;line-height:1.45;color:${C.ink}">${value}</td></tr>`;
}

export function buildOrderMail(order: OrderMailData, storePhone = STORE_INFO.phone) {
  const money = (value: number | string) => `${formatAmount(value)}&nbsp;${escapeHtml(currencyLabel(order.currency))}`;
  const { streetAddress, postalCode, addressLocality } = STORE_INFO.address;
  const phoneHref = order.phone.replace(/[^\d+]/g, '');
  const link = (href: string, label: string) =>
    `<a href="${escapeHtml(href)}" style="color:${C.tomatoInk};font-weight:700;text-decoration:underline">${escapeHtml(label)}</a>`;

  const facts = [
    fact('Client', `<b>${escapeHtml(order.fullName)}</b>`),
    fact('Telefon', link(`tel:${phoneHref}`, order.phone)),
    order.email ? fact('Email', link(`mailto:${order.email}`, order.email)) : '',
    fact(
      'Ridicare',
      `<b>${escapeHtml(DESAGA_LOCATION_NAME)}</b><br><span style="color:${C.ink2}">${escapeHtml(streetAddress)}, ${escapeHtml(postalCode)} ${escapeHtml(addressLocality)}</span>`
    ),
    fact('Plată', 'Cash la ridicare'),
    order.message ? fact('Mesaj', escapeHtml(order.message).replace(/\n/g, '<br>')) : '',
  ].join('');

  const th = `padding:8px 0;border-bottom:1px solid ${C.lineStrong};font-family:${DISPLAY};font-size:11px;font-weight:700;letter-spacing:.1em;text-transform:uppercase;color:${C.ink3};`;
  const td = `padding:12px 0;border-bottom:1px solid ${C.line};font-family:${TEXT};font-size:16px;color:${C.ink};`;
  const rows = order.items
    .map(
      (item) =>
        `<tr><td style="${td}">${escapeHtml(item.product_name)}</td><td align="center" style="${td}color:${C.ink2};white-space:nowrap">× ${escapeHtml(item.quantity)}</td><td align="right" style="${td}white-space:nowrap"><b>${money(item.line_total)}</b></td></tr>`
    )
    .join('');

  return {
    subject: `Comandă nouă ${order.orderNumber} – ${order.fullName} (${formatAmount(order.total)} ${currencyLabel(order.currency)})`,
    htmlContent: `<!doctype html><html lang="ro"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>
<body style="margin:0;padding:0;background:${C.paper}">
<table width="100%" cellpadding="0" cellspacing="0" role="presentation" style="background:${C.paper}"><tr><td align="center" style="padding:20px 12px">
<table width="600" cellpadding="0" cellspacing="0" role="presentation" style="width:100%;max-width:600px">

<tr><td style="padding:0 0 16px"><img src="${escapeHtml(absoluteUrl('/images/shared/logo.png'))}" alt="${escapeHtml(STORE_INFO.name)}" height="44" style="display:block;height:44px;width:auto;border:0;font-family:${DISPLAY};font-size:18px;font-weight:700;color:${C.ink}"></td></tr>

<tr><td style="background:${C.surface};border:1px solid ${C.line};border-radius:5px;padding:28px 28px 8px">
  <table cellpadding="0" cellspacing="0" role="presentation"><tr><td width="30" height="2" style="width:30px;height:2px;line-height:2px;font-size:0;background:${C.tomato}">&nbsp;</td></tr></table>
  <div style="padding-top:14px;font-family:${DISPLAY};font-size:12px;font-weight:700;letter-spacing:.1em;text-transform:uppercase;color:${C.tomatoInk}">Comandă nouă</div>
  <div style="padding:4px 0 20px;font-family:${DISPLAY};font-size:30px;line-height:1.15;font-weight:700;color:${C.ink}">#${escapeHtml(order.orderNumber)}</div>

  <table width="100%" cellpadding="0" cellspacing="0" role="presentation" style="border-top:1px solid ${C.line}">${facts}</table>

  <div style="padding:26px 0 6px;font-family:${DISPLAY};font-size:12px;font-weight:700;letter-spacing:.1em;text-transform:uppercase;color:${C.tomatoInk}">Produse</div>
  <table width="100%" cellpadding="0" cellspacing="0" role="presentation">
    <tr><th align="left" style="${th}">Produs</th><th align="center" style="${th}">Cant.</th><th align="right" style="${th}">Total</th></tr>${rows}
  </table>

  <table width="100%" cellpadding="0" cellspacing="0" role="presentation"><tr>
    <td style="padding:18px 0 22px;font-family:${DISPLAY};font-size:13px;font-weight:700;letter-spacing:.1em;text-transform:uppercase;color:${C.ink2}">Total de plată</td>
    <td align="right" style="padding:18px 0 22px;font-family:${DISPLAY};font-size:26px;font-weight:700;color:${C.ink};white-space:nowrap">${money(order.total)}</td>
  </tr></table>
</td></tr>

<tr><td style="padding-top:16px">
  <table width="100%" cellpadding="0" cellspacing="0" role="presentation" style="background:${C.slab};border-top:3px solid ${C.tomato};border-radius:0 0 5px 5px"><tr><td style="padding:18px 24px;font-family:${TEXT};font-size:14px;line-height:1.6;color:rgba(255,255,255,.72)">
    <b style="font-family:${DISPLAY};font-size:15px;color:#ffffff">${escapeHtml(STORE_INFO.name)}</b><br>
    ${escapeHtml(streetAddress)}, ${escapeHtml(postalCode)} ${escapeHtml(addressLocality)}<br>
    <a href="${escapeHtml(toTelHref(storePhone))}" style="color:#ffffff;text-decoration:underline">${escapeHtml(storePhone)}</a>
  </td></tr></table>
</td></tr>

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

  const { orderRecipients, phone } = await getSiteSettings();
  const { subject, htmlContent } = buildOrderMail(order, phone);
  const response = await fetch(BREVO_SEND_URL, {
    method: 'POST',
    headers: { 'api-key': apiKey, 'content-type': 'application/json', accept: 'application/json' },
    body: JSON.stringify({
      sender: { name: env.NEWSLETTER_FROM_NAME?.trim() || 'DeSaga cu Legume', email: fromEmail },
      to: orderRecipients.map((email) => ({ email })),
      subject,
      htmlContent,
    }),
    signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
  });

  if (!response.ok) {
    throw new Error(`Brevo ${response.status}: ${(await response.text().catch(() => '')).slice(0, 300)}`);
  }
}
