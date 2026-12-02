import { json, type RequestEvent } from '@sveltejs/kit';
import { EMAIL_PATTERN, isValidDayHours, MAX_LEI, type SiteSettings } from '$lib/site-settings';
import { logRouteError } from '$lib/server/log';
import { noStoreHeaders } from '$lib/server/pagination';
import { clearSettingsCache, getSiteSettings, saveSiteSettings } from '$lib/server/site-settings';
import {
  arrayField,
  booleanField,
  cleanString,
  LIMITS,
  numberField,
  readJsonBody,
  RequestValidationError,
  stringField,
  validationErrorResponse,
} from '$lib/server/validation';

function forbidden() {
  return json({ error: 'Acces interzis.' }, { status: 403 });
}

function urlField(body: Record<string, unknown>, field: string, fieldLabel: string) {
  return stringField(body, field, { max: 300, pattern: /^https?:\/\/\S+$/i, fieldLabel });
}

function parseSettings(body: Record<string, unknown>): SiteSettings {
  const hours = arrayField(body, 'hours', 7);
  if (hours.length !== 7 || !hours.every(isValidDayHours)) {
    throw new RequestValidationError('Program invalid: ora de deschidere trebuie să fie înaintea celei de închidere.');
  }

  const orderRecipients = arrayField(body, 'orderRecipients', 5).map(cleanString).filter(Boolean);
  if (!orderRecipients.length || !orderRecipients.every((email) => EMAIL_PATTERN.test(email))) {
    throw new RequestValidationError('Adaugă cel puțin o adresă de email validă pentru comenzi noi.');
  }

  return {
    hours: hours.map((day) => (day ? { open: day.open, close: day.close } : null)),
    contactEmail: stringField(body, 'contactEmail', { required: true, max: 120, pattern: EMAIL_PATTERN, fieldLabel: 'Emailul de contact' }),
    phone: stringField(body, 'phone', { required: true, max: 30, pattern: /^\+?[\d\s().-]{6,}$/, fieldLabel: 'Telefonul' }),
    announcement: stringField(body, 'announcement', { max: 240, fieldLabel: 'Anunțul' }),
    showStockQuantity: booleanField(body, 'showStockQuantity'),
    orderRecipients,
    hambarUrl: urlField(body, 'hambarUrl', 'Linkul Hambar'),
    hambarVisible: booleanField(body, 'hambarVisible'),
    ownDelivery: booleanField(body, 'ownDelivery'),
    deliveryFee: numberField(body, 'deliveryFee', { required: true, min: 0, max: MAX_LEI, fieldLabel: 'Taxa de livrare' }),
    freeDeliveryFrom: numberField(body, 'freeDeliveryFrom', { required: true, min: 0, max: MAX_LEI, fieldLabel: 'Pragul de livrare gratuită' }),
    deliveryAreas: stringField(body, 'deliveryAreas', { max: 300, fieldLabel: 'Zonele de livrare' }),
    facebookUrl: urlField(body, 'facebookUrl', 'Linkul Facebook'),
    instagramUrl: urlField(body, 'instagramUrl', 'Linkul Instagram'),
    partnerUrl: urlField(body, 'partnerUrl', 'Linkul partener'),
    partnerLabel: stringField(body, 'partnerLabel', { max: 60, fieldLabel: 'Numele partenerului' }),
    footerTagline: stringField(body, 'footerTagline', { max: 240, fieldLabel: 'Textul din subsol' }),
    orderResponseHours: numberField(body, 'orderResponseHours', { required: true, integer: true, min: 1, max: 168, fieldLabel: 'Termenul de confirmare' }),
  };
}

export async function GET({ locals, setHeaders }: RequestEvent) {
  if (!locals.isAdmin) return forbidden();
  clearSettingsCache(); // the editor must not start from a stale copy
  setHeaders(noStoreHeaders);
  return json({ settings: await getSiteSettings() });
}

export async function PUT({ locals, request }: RequestEvent) {
  if (!locals.isAdmin || !locals.user) return forbidden();

  try {
    const settings = parseSettings(await readJsonBody(request, { maxBytes: LIMITS.tinyJson }));
    await saveSiteSettings(settings, locals.user.id);
    return json({ settings });
  } catch (error) {
    const validation = validationErrorResponse(error);
    if (validation) return validation;

    // 42P01 / PGRST205: the migration has not been run yet.
    const code = (error as { code?: string })?.code;
    if (code === '42P01' || code === 'PGRST205') {
      return json(
        { error: 'Tabelul de setări lipsește. Rulează supabase/migrations/20261130_site_settings.sql în Supabase.' },
        { status: 503 }
      );
    }

    const requestId = logRouteError('Settings save failed', error);
    return json({ error: 'Nu am putut salva setările.', requestId }, { status: 500 });
  }
}
