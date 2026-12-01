import type { LayoutServerLoad } from './$types';

// Puts the product lists in the server-rendered HTML; the pages still refresh
// them in the browser. A failed read leaves the client to load as before.
export const load: LayoutServerLoad = async ({ fetch }) => {
  const res = await fetch('/api/products?limit=100');
  return { products: res.ok ? ((await res.json()).items ?? []) : [] };
};
