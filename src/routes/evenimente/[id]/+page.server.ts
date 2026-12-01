import { error } from '@sveltejs/kit';
import type { PageServerLoad } from './$types';

// Event title, text and image have to be in the server HTML for search and sharing.
export const load: PageServerLoad = async ({ params, fetch }) => {
  const res = await fetch(`/api/evenimente/${encodeURIComponent(params.id)}`);
  // The API answers 400 for an unknown or unpublished event.
  if (!res.ok) error(res.status >= 500 ? 503 : 404, 'Evenimentul nu a fost găsit.');
  return { event: (await res.json()).item };
};
