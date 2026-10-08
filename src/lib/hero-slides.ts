// Turns the live catalog into the photographs the home page hero cycles
// through. Kept out of +page.svelte so the selection rules (in stock only,
// one photo per product, no repeats, a hard cap) are testable and stated in
// one place. See [[components/HeroSlideshow]] for the rendering side.
import { categoryMeta } from '$lib/categories';
import { formatProductPrice } from '$lib/format';
import { productImageUrls, type Product } from '$lib/stores/products';

export type HeroSlide = {
  url: string;
  /** Market-board label. Usually the product name. */
  label?: string;
  /** Small line under the label - category and price. */
  meta?: string;
  /** Makes the caption a link through to the product. */
  href?: string;
  alt?: string;
};

/**
 * A hero that cycles forever is noise. Six photographs is roughly half a
 * minute of dwell, which is longer than anyone stares at a header.
 */
export const HERO_SLIDE_LIMIT = 6;

export type BuildHeroSlidesOptions = {
  /** Shown first, so the largest-paint image is a known-good local file. */
  leadSlide?: HeroSlide | null;
  limit?: number;
};

/**
 * One slide per in-stock product, in the order given (the home page already
 * sorts by stock then priority), capped and de-duplicated by image URL.
 *
 * Out-of-stock products are skipped on purpose: the hero is the shop window,
 * and putting a photograph of something you cannot buy today in it is the
 * fastest way to make the stock list downstream look like it is lying.
 */
export function buildProductHeroSlides(
  products: readonly Product[],
  options: BuildHeroSlidesOptions = {},
): HeroSlide[] {
  const { leadSlide = null, limit = HERO_SLIDE_LIMIT } = options;

  const slides: HeroSlide[] = [];
  const seen = new Set<string>();

  if (leadSlide?.url) {
    slides.push(leadSlide);
    seen.add(leadSlide.url);
  }

  for (const product of products) {
    if (slides.length >= limit) break;
    if (!product?.in_stock) continue;

    const url = productImageUrls(product)[0];
    if (!url || seen.has(url)) continue;

    seen.add(url);

    const category = categoryMeta(product.category);
    slides.push({
      url,
      label: product.name,
      meta: `${category.name} · ${formatProductPrice(product.price, 'RON', product.measure_unit)}`,
      href: product.id ? `/produse/${product.id}` : undefined,
      alt: `${product.name} - ${category.name} de la DeSaga cu Legume`,
    });
  }

  return slides;
}
