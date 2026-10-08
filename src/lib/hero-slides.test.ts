import { describe, expect, it } from 'vitest';
import { buildProductHeroSlides, HERO_SLIDE_LIMIT, type HeroSlide } from './hero-slides';
import type { Product } from './stores/products';

function makeProduct(overrides: Partial<Product> = {}): Product {
  return {
    id: 'p1',
    name: 'Roșii cherry',
    description: '',
    category: 'legume',
    price: 12,
    measure_unit: 'PER_KG',
    image_url: 'https://example.com/a.jpg',
    images: [],
    in_stock: true,
    ...overrides,
  };
}

const lead: HeroSlide = { url: '/images/home/hero-produse-locale.jpg', alt: 'Stand' };

describe('buildProductHeroSlides', () => {
  it('returns an empty list when there is nothing to show', () => {
    expect(buildProductHeroSlides([])).toEqual([]);
  });

  it('keeps the lead slide first so the largest paint stays a local file', () => {
    const slides = buildProductHeroSlides([makeProduct()], { leadSlide: lead });

    expect(slides[0]).toEqual(lead);
    expect(slides[1]?.url).toBe('https://example.com/a.jpg');
  });

  it('skips products that are out of stock', () => {
    const slides = buildProductHeroSlides([
      makeProduct({ id: 'a', in_stock: false, image_url: 'https://example.com/gone.jpg' }),
      makeProduct({ id: 'b', in_stock: true, image_url: 'https://example.com/here.jpg' }),
    ]);

    expect(slides.map((slide) => slide.url)).toEqual(['https://example.com/here.jpg']);
  });

  it('skips products with no photograph at all', () => {
    const slides = buildProductHeroSlides([
      makeProduct({ id: 'a', image_url: '', images: [] }),
      makeProduct({ id: 'b', image_url: 'https://example.com/ok.jpg' }),
    ]);

    expect(slides.map((slide) => slide.url)).toEqual(['https://example.com/ok.jpg']);
  });

  it('uses one photo per product, not the whole gallery', () => {
    const slides = buildProductHeroSlides([
      makeProduct({
        id: 'a',
        image_url: 'https://example.com/first.jpg',
        images: [
          { url: 'https://example.com/first.jpg' },
          { url: 'https://example.com/second.jpg' },
        ],
      }),
    ]);

    expect(slides).toHaveLength(1);
    expect(slides[0].url).toBe('https://example.com/first.jpg');
  });

  it('de-duplicates by image url, including against the lead slide', () => {
    const slides = buildProductHeroSlides(
      [
        makeProduct({ id: 'a', image_url: lead.url }),
        makeProduct({ id: 'b', image_url: 'https://example.com/b.jpg' }),
        makeProduct({ id: 'c', image_url: 'https://example.com/b.jpg' }),
      ],
      { leadSlide: lead },
    );

    expect(slides.map((slide) => slide.url)).toEqual([lead.url, 'https://example.com/b.jpg']);
  });

  it('caps the set so the hero does not cycle forever', () => {
    const products = Array.from({ length: 20 }, (_, index) =>
      makeProduct({ id: `p${index}`, image_url: `https://example.com/${index}.jpg` }),
    );

    expect(buildProductHeroSlides(products)).toHaveLength(HERO_SLIDE_LIMIT);
    expect(buildProductHeroSlides(products, { limit: 3 })).toHaveLength(3);
  });

  it('counts the lead slide against the cap', () => {
    const products = Array.from({ length: 20 }, (_, index) =>
      makeProduct({ id: `p${index}`, image_url: `https://example.com/${index}.jpg` }),
    );

    const slides = buildProductHeroSlides(products, { leadSlide: lead, limit: 4 });

    expect(slides).toHaveLength(4);
    expect(slides[0].url).toBe(lead.url);
  });

  it('captions each slide with the product name, category and price', () => {
    const [slide] = buildProductHeroSlides([
      makeProduct({ id: 'x1', name: 'Zacuscă de casă', category: 'la-borcan', price: 24 }),
    ]);

    expect(slide.label).toBe('Zacuscă de casă');
    expect(slide.meta).toContain('La borcan');
    expect(slide.meta).toContain('24');
    expect(slide.href).toBe('/produse/x1');
    expect(slide.alt).toContain('Zacuscă de casă');
  });

  it('leaves the caption unlinked when the product has no id', () => {
    const [slide] = buildProductHeroSlides([makeProduct({ id: '' })]);

    expect(slide.href).toBeUndefined();
  });

  it('preserves the order it is given', () => {
    const slides = buildProductHeroSlides([
      makeProduct({ id: 'a', image_url: 'https://example.com/a.jpg' }),
      makeProduct({ id: 'b', image_url: 'https://example.com/b.jpg' }),
      makeProduct({ id: 'c', image_url: 'https://example.com/c.jpg' }),
    ]);

    expect(slides.map((slide) => slide.url)).toEqual([
      'https://example.com/a.jpg',
      'https://example.com/b.jpg',
      'https://example.com/c.jpg',
    ]);
  });
});
