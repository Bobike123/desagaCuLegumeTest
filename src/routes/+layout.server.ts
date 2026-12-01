import { publicSettings } from '$lib/site-settings';
import { getSiteSettings } from '$lib/server/site-settings';
import type { LayoutServerLoad } from './$types';

export const load: LayoutServerLoad = async () => ({
  settings: publicSettings(await getSiteSettings()),
});
