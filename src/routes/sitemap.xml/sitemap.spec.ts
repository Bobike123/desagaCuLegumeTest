import { readFile } from 'node:fs/promises';
import { describe, expect, it } from 'vitest';
import { PUBLIC_SITEMAP_PATHS, absoluteUrl } from '$lib/seo/site';
import { GET } from './+server';

describe('robots.txt and sitemap.xml', () => {
  it('lists only the admin and API prefixes in robots.txt, not the trap paths', async () => {
    const robots = await readFile('static/robots.txt', 'utf8');

    expect(robots.match(/^Disallow: .*$/gm)).toEqual(['Disallow: /admin/', 'Disallow: /api/']);
    expect(robots).toContain('Sitemap: https://desagaculegume.ro/sitemap.xml');
  });

  const fakeFetch = (async (url: string) =>
    new Response(
      JSON.stringify({
        items: url.startsWith('/api/products') ? [{ id: '8', slug: 'cartofi-noi-albi' }] : [{ id: '3' }],
      })
    )) as unknown as typeof fetch;

  it('includes pages, products and events and excludes decoy pages', async () => {
    const response = await GET({ fetch: fakeFetch });
    const xml = await response.text();

    expect(response.headers.get('Content-Type')).toContain('application/xml');
    for (const path of PUBLIC_SITEMAP_PATHS) {
      expect(xml).toContain(`<loc>${absoluteUrl(path)}</loc>`);
    }

    expect(xml).toContain('<loc>https://desagaculegume.ro/legume-proaspete-cluj-napoca</loc>');
    expect(xml).toContain('<loc>https://desagaculegume.ro/produse/cartofi-noi-albi</loc>');
    expect(xml).toContain('<loc>https://desagaculegume.ro/evenimente/3</loc>');
    expect(xml).not.toContain('/security-decoy');
    expect(xml).not.toContain('/admin-backup');
    expect(xml).not.toContain('/.env');
  });

  it('keeps the fixed pages when the catalog cannot be read', async () => {
    const response = await GET({ fetch: (async () => { throw new Error('down'); }) as unknown as typeof fetch });

    expect(await response.text()).toContain('<loc>https://desagaculegume.ro/evenimente</loc>');
  });
});
