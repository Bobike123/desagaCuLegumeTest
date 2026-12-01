import { PUBLIC_SITEMAP_PATHS, absoluteUrl } from '$lib/seo/site';
import { productHref } from '$lib/stores/products';

function xmlEscape(value: string) {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

// A failed read still leaves the fixed pages in the sitemap.
async function items(fetcher: typeof fetch, url: string) {
  try {
    const res = await fetcher(url);
    return res.ok ? ((await res.json()).items ?? []) : [];
  } catch {
    return [];
  }
}

export async function GET({ fetch }: { fetch: typeof globalThis.fetch }) {
  // shortcut: first 100 products and events, paginate once either list outgrows that.
  const [products, events] = await Promise.all([
    items(fetch, '/api/products?limit=100'),
    items(fetch, '/api/evenimente?limit=100'),
  ]);
  const paths = [
    ...PUBLIC_SITEMAP_PATHS,
    ...products.map(productHref),
    ...events.map((event: { id: string | number }) => `/evenimente/${event.id}`),
  ];
  const lastmod = new Date().toISOString().slice(0, 10);
  const urls = paths.map(
    (path) => `  <url>
    <loc>${xmlEscape(absoluteUrl(path))}</loc>
    <lastmod>${lastmod}</lastmod>
    <changefreq>${path === '/' ? 'daily' : 'weekly'}</changefreq>
    <priority>${path === '/' ? '1.0' : '0.7'}</priority>
  </url>`
  ).join('\n');

  return new Response(`<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls}
</urlset>
`, {
    headers: {
      'Content-Type': 'application/xml; charset=utf-8',
      'Cache-Control': 'public, max-age=3600, s-maxage=3600',
    },
  });
}
