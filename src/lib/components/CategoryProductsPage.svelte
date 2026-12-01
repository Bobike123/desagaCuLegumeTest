<script lang="ts">
  import Hero from '$lib/components/Hero.svelte';
  import ProductCard from '$lib/components/ProductCard.svelte';
  import { page } from '$app/stores';
  import { getAllProducts, normalizeProduct, sortProductPriority, type Product } from '$lib/stores/products';
  import { siteSettings } from '$lib/stores/site-settings';
  import Seo from '$lib/components/Seo.svelte';
  import { phoneHref as toTelHref } from '$lib/site-settings';
  import { formatCount } from '$lib/format';
  import { categoryMeta } from '$lib/categories';
  import { onMount } from 'svelte';

  // Shared layout for every /produse/<slug> category page. All the copy comes
  // from the category metadata, so the three category pages are thin wrappers.
  export let slug: string;

  $: phoneHref = toTelHref($siteSettings.phone);
  $: meta = categoryMeta(slug);

  let products: Product[] = ($page.data?.products ?? [])
    .map(normalizeProduct)
    .filter((p: Product) => p.in_stock && categoryMeta(p.category).slug === slug)
    .sort(sortProductPriority);
  let loading = products.length === 0;

  onMount(async () => {
    const fresh = (await getAllProducts(slug)).filter((p: Product) => p.in_stock === true).sort(sortProductPriority);
    if (fresh.length > 0) products = fresh;
    loading = false;
  });
</script>

<Seo title={`${meta.page.title} - DeSaga cu Legume`} description={`${meta.page.subtitle} DeSaga cu Legume, Cluj-Napoca.`} />

<Hero title={meta.page.title} subtitle={meta.page.subtitle} backgroundImage={meta.page.hero} height="300px" />

<section class="category-page py-5">
  <div class="container">
    <div class="intro-card">
      {#if meta.icon}<div class="intro-icon"><i class={`bi ${meta.icon}`} aria-hidden="true"></i></div>{/if}
      <div>
        <p class="eyebrow mb-2">{meta.page.introEyebrow}</p>
        <h2>{meta.page.introTitle}</h2>
        <p class="lead mb-0">{meta.page.introLead}</p>
      </div>
      <div class="intro-actions">
        <a href="/produse" class="btn btn-outline-primary"><i class="bi bi-grid-3x3-gap"></i> Toate produsele</a>
        <a href={phoneHref} class="btn btn-primary"><i class="bi bi-telephone"></i> Sună pentru stoc</a>
      </div>
    </div>

    <div class="info-grid">
      {#each meta.page.infoCards as card}
        <div class="info-card"><strong>{card.title}</strong><span>{card.text}</span></div>
      {/each}
    </div>

    <div class="section-head">
      <div>
        <h3>Produse disponibile acum</h3>
        <p>Afișăm doar produsele aflate acum în stoc.</p>
      </div>
      <span class="count-pill">{formatCount(products.length, 'produs', 'produse')}</span>
    </div>

    {#if loading}
      <div class="products-grid" aria-label="Se încarcă produsele">
        {#each Array(8) as _}
          <div class="skeleton"></div>
        {/each}
      </div>
    {:else if products.length === 0}
      <div class="empty-state">
        <div class="empty-icon"><i class="bi bi-info-circle"></i></div>
        <div>
          <h4>Niciun produs disponibil momentan</h4>
          <p>Stocul se schimbă des; confirmă telefonic ce se găsește azi la rulotă.</p>
          <div class="empty-actions">
            <a href="/produse" class="btn btn-outline-primary">Vezi toate produsele</a>
            <a href={phoneHref} class="btn btn-primary">Sună pentru stocul de azi</a>
          </div>
        </div>
      </div>
    {:else}
      <div class="products-grid">
        {#each products as product (product.id)}
          <ProductCard {product} />
        {/each}
      </div>
    {/if}
  </div>
</section>

<style>
  .category-page {
    background: var(--paper);
  }

  .intro-card {
    display: grid;
    grid-template-columns: auto 1fr;
    gap: 16px;
    align-items: flex-start;
    margin-bottom: 24px;
    padding: 20px;
    border-radius: var(--radius-lg);
    border: 1px solid rgba(181, 42, 47, 0.14);
    background: #fff;
  }

  @media (min-width: 992px) {
    .intro-card {
      grid-template-columns: auto 1fr auto;
      align-items: center;
    }
  }

  .intro-icon {
    width: 52px;
    height: 52px;
    border-radius: var(--radius);
    display: grid;
    place-items: center;
    color: var(--desaga-blue);
    background: rgba(28, 26, 23, 0.04);
    font-size: 1.35rem;
  }

  .eyebrow {
    color: var(--desaga-blue);
    font-weight: 700;
    text-transform: uppercase;
    letter-spacing: 0.08em;
    font-size: 0.78rem;
  }

  .intro-card h2 {
    margin: 0 0 0.4rem;
    color: var(--ink);
    font-weight: 700;
    letter-spacing: -0.04em;
  }

  .intro-card .lead {
    color: rgba(0, 0, 0, 0.68);
    line-height: 1.65;
  }

  .intro-actions,
  .empty-actions {
    display: flex;
    gap: 10px;
    flex-wrap: wrap;
  }

  .info-grid {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(190px, 1fr));
    gap: 12px;
    margin-bottom: 28px;
  }

  .info-card {
    border-radius: var(--radius);
    border: 1px solid var(--line);
    background: #fff;
    padding: 14px;
  }

  .info-card strong {
    display: block;
    color: var(--ink);
    margin-bottom: 4px;
  }

  .info-card span {
    color: rgba(0, 0, 0, 0.66);
    font-size: 0.92rem;
  }

  .section-head {
    display: flex;
    justify-content: space-between;
    gap: 12px;
    align-items: end;
    flex-wrap: wrap;
    margin-bottom: 16px;
  }

  .section-head h3 {
    margin: 0 0 0.25rem;
    color: var(--ink);
    font-weight: 700;
  }

  .section-head p {
    margin: 0;
    color: rgba(0, 0, 0, 0.64);
  }

  .count-pill {
    display: inline-flex;
    align-items: center;
    border-radius: var(--radius-sm);
    padding: 7px 12px;
    color: var(--desaga-blue);
    background: rgba(28, 26, 23, 0.04);
    font-weight: 700;
  }

  .products-grid {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(250px, 1fr));
    gap: 18px;
  }

  @media (max-width: 767.98px) {
    .products-grid {
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 10px;
    }
  }

  @media (max-width: 576px) {
    .intro-card {
      grid-template-columns: 1fr;
    }

    .intro-actions .btn,
    .empty-actions .btn {
      width: 100%;
    }
  }

  .skeleton {
    height: 360px;
    border-radius: var(--radius);
    background: linear-gradient(90deg, rgba(0, 0, 0, 0.05), rgba(0, 0, 0, 0.1), rgba(0, 0, 0, 0.05));
    background-size: 200% 100%;
    animation: shimmer 1.2s infinite linear;
  }

  @keyframes shimmer {
    from { background-position: 200% 0; }
    to { background-position: -200% 0; }
  }

  .empty-state {
    display: grid;
    grid-template-columns: auto 1fr;
    gap: 16px;
    padding: 20px;
    border-radius: var(--radius-lg);
    background: #fff;
    border: 1px solid rgba(181, 42, 47, 0.14);
  }

  .empty-icon {
    width: 48px;
    height: 48px;
    border-radius: var(--radius);
    display: grid;
    place-items: center;
    color: var(--desaga-blue);
    background: rgba(28, 26, 23, 0.04);
  }

  .empty-state h4 {
    margin: 0 0 0.4rem;
    color: var(--ink);
    font-weight: 700;
  }

  .empty-state p {
    color: rgba(0, 0, 0, 0.68);
  }
</style>
