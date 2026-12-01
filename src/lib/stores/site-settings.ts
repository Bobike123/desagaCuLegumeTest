import { derived } from 'svelte/store';
import { page } from '$app/stores';
import { DEFAULT_SETTINGS, publicSettings, type PublicSiteSettings } from '$lib/site-settings';

const fallback = publicSettings(DEFAULT_SETTINGS);

// Root layout data; the fallback covers error pages and component tests.
export const siteSettings = derived(page, ($page): PublicSiteSettings => $page.data?.settings ?? fallback);
