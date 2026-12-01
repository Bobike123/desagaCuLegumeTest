import { normalizeSettings, type SiteSettings } from '$lib/site-settings';
import { createAdminClient } from '$lib/server/supabase';

// Every page render reads the settings, so keep them in memory briefly.
// shortcut: other serverless instances see a change only after TTL_MS; use a
// shared cache if edits must be instant everywhere.
const TTL_MS = 30_000;
let cache: { value: SiteSettings; expires: number } | null = null;

export const DEFAULT_ORDER_RECIPIENTS = ['desagaculegume@gmail.com', 'claudiuispas563@gmail.com'];

export function clearSettingsCache() {
  cache = null;
}

/** Never throws: a missing table or a database outage yields the defaults. */
export async function getSiteSettings(): Promise<SiteSettings> {
  if (cache && cache.expires > Date.now()) return cache.value;

  let stored: unknown = null;
  try {
    const { data, error } = await createAdminClient()
      .from('site_settings')
      .select('settings')
      .eq('id', 1)
      .maybeSingle();
    if (error) throw error;
    stored = data?.settings;
  } catch (error) {
    console.warn('[settings] folosesc valorile implicite', (error as { message?: string })?.message);
    if (cache) return cache.value;
  }

  const value = normalizeSettings({ orderRecipients: DEFAULT_ORDER_RECIPIENTS, ...(stored as object | null) });
  cache = { value, expires: Date.now() + TTL_MS };
  return value;
}

export async function saveSiteSettings(settings: SiteSettings, userId: number) {
  const { error } = await createAdminClient()
    .from('site_settings')
    .upsert({ id: 1, settings, updated_by: userId });
  if (error) throw error;
  clearSettingsCache();
}
