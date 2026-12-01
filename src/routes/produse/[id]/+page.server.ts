import { error, redirect } from '@sveltejs/kit';
import { isUrlSlug } from '$lib/stores/products';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ params, fetch }) => {
  const res = await fetch(`/api/products/${encodeURIComponent(params.id)}`);
  if (res.status === 404 || res.status === 400) error(404, 'Produsul nu a fost găsit.');
  if (!res.ok) error(503, 'Nu am putut încărca produsul. Încearcă din nou.');

  const { item } = await res.json();
  // Old numeric links keep working and point search engines at the slug.
  if (isUrlSlug(item.slug) && params.id !== item.slug) redirect(301, `/produse/${item.slug}`);
  return { product: item };
};
