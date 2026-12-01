<script lang="ts">
  import { browser } from "$app/environment";
  import { siteSettings } from "$lib/stores/site-settings";
  import ProductCard from "$lib/components/ProductCard.svelte";
  import ProductImageSlideshow from "$lib/components/ProductImageSlideshow.svelte";
  import Seo from "$lib/components/Seo.svelte";
  import { cart } from "$lib/stores/cart";
  import { normalizeProduct, productImageUrls, productsStore, sortProductPriority, type Product } from "$lib/stores/products";
  import { PLACEHOLDER_IMAGE } from "$lib/images";
  import { formatAmount, formatCount, productMeasureUnitSuffix, productPromotionBadges } from "$lib/format";
  import { categoryMeta as getCategoryMeta } from "$lib/categories";
  import { cartLimit } from "$lib/cart-limits";
  import { formatSchedule, phoneHref } from "$lib/site-settings";

  // Loaded on the server, so the name, price and meta tags are in the HTML.
  export let data;

  let relatedProducts: Product[] = [];

  $: settings = $siteSettings;
  $: product = normalizeProduct(data.product);
  $: imageUrls = productImageUrls(product);
  $: slideshowImages = imageUrls.length > 0 ? imageUrls : [PLACEHOLDER_IMAGE];
  $: currentQty = $cart.items.find((item) => item.productId === product.id)?.quantity ?? 0;
  $: atLimit = currentQty >= cartLimit(product.stock_quantity);
  $: catMeta = getCategoryMeta(product.category);
  $: categoryHref = `/produse/${catMeta.slug}`;
  $: measureUnitSuffix = productMeasureUnitSuffix(product.measure_unit);
  $: promotionBadges = productPromotionBadges(product.promotion_label);
  $: hasPromotion = promotionBadges.length > 0;
  $: stockLabel = !product.in_stock
    ? "Stoc epuizat"
    : settings.showStockQuantity && product.stock_quantity
      ? formatCount(product.stock_quantity, "disponibil", "disponibile")
      : "În stoc";
  $: metaDescription =
    product.description ||
    `${product.name}: ${formatAmount(product.price)} lei / ${measureUnitSuffix}. Comandă online și ridică de la rulota DeSaga din Cluj-Napoca.`;

  $: if (browser) void loadRelated(product.id, product.category);

  async function loadRelated(id: string, category: string) {
    relatedProducts = [];
    const all = await productsStore.loadAll(category);
    if (id !== product.id) return;
    relatedProducts = all
      .filter((x: Product) => x.id !== id && x.in_stock === true)
      .sort(sortProductPriority)
      .slice(0, 4);
  }

  function inc() {
    if (!product.in_stock) return;
    cart.addProduct(product, 1);
  }

  function dec() {
    cart.setQuantity(product.id, Math.max(0, currentQty - 1));
  }
</script>

<Seo title={`${product.name} - DeSaga cu Legume`} description={metaDescription} image={imageUrls[0]} />

<div class="product-detail-page">
  <div class="container py-5">
      <nav aria-label="breadcrumb" class="mb-4">
        <ol class="breadcrumb">
          <li class="breadcrumb-item"><a href="/">Acasă</a></li>
          <li class="breadcrumb-item"><a href="/produse">Produse</a></li>
          <li class="breadcrumb-item active" aria-current="page">{product.name}</li>
        </ol>
      </nav>

      <section class:promoted={hasPromotion} class="product-shell">
        <div class="product-media">
          <ProductImageSlideshow images={slideshowImages} alt={product.name} variant="detail" interactive={true} />
          <!-- The promotion labels used to be repeated here over the photo as
               well as beside the title. One placement is enough; the pair next
               to the title sits with the price, where it is legible. -->

          <div class={`stock-ribbon ${product.in_stock ? "stock-ribbon--ok" : "stock-ribbon--off"}`}>
            <i class={`bi ${product.in_stock ? "bi-check2-circle" : "bi-exclamation-circle"}`}></i>
            {stockLabel}
          </div>
        </div>

        <div class="product-info">
          <a href="/produse" class="back-link"><i class="bi bi-arrow-left"></i> Înapoi la produse</a>

          <div class="top-pills">
            <a class={`category-pill ${catMeta.tone}`} href={categoryHref}>
              {#if catMeta.icon}<i class={`bi ${catMeta.icon}`} aria-hidden="true"></i>{/if}
              {catMeta.name}
            </a>
            {#if hasPromotion}
              {#each promotionBadges as badge}
                <span class="promo-pill">{badge}</span>
              {/each}
            {/if}
          </div>

          <h1>{product.name}</h1>

          {#if product.description}
            <p class="description">{product.description}</p>
          {:else}
            <p class="description muted">Descrierea produsului va fi actualizată în curând.</p>
          {/if}

          <div class="purchase-card">
            <div>
              <div class="price-label">Preț / {measureUnitSuffix}</div>
              <div class="price">
                {formatAmount(product.price)}
                <span>lei</span>
                <span class="price-unit">/ {measureUnitSuffix}</span>
              </div>
            </div>

            <div class="status-box">
              <i class={`bi ${product.in_stock ? "bi-basket" : "bi-clock"}`}></i>
              <div>
                <strong>{product.in_stock ? "Disponibil pentru comandă" : "Momentan indisponibil"}</strong>
                <span>{product.in_stock ? "Adaugă în coș sau confirmă telefonic stocul." : "Sună pentru următoarea disponibilitate."}</span>
              </div>
            </div>

            {#if product.in_stock}
              {#if currentQty === 0}
                <button type="button" class="btn btn-primary btn-lg" on:click={inc}>
                  <i class="bi bi-basket"></i> Adaugă în coș
                </button>
              {:else}
                <div class="quantity-row">
                  <div class="stepper" role="group" aria-label="Cantitate în coș">
                    <button type="button" on:click={dec} aria-label="Scade cantitatea"><i class="bi bi-dash"></i></button>
                    <span>{currentQty}</span>
                    <button type="button" on:click={inc} disabled={atLimit} aria-label={atLimit ? "Cantitatea maximă disponibilă este în coș" : "Crește cantitatea"}><i class="bi bi-plus"></i></button>
                  </div>
                  <a href="/cos" class="btn btn-primary"><i class="bi bi-cart"></i> Vezi coșul</a>
                </div>
              {/if}
            {:else}
              <a href={phoneHref(settings.phone)} class="btn btn-outline-primary btn-lg">
                <i class="bi bi-telephone"></i> Sună pentru detalii
              </a>
            {/if}
          </div>

          <div class="help-strip">
            <div><i class="bi bi-geo-alt"></i> Ridicare: Str. Constantin Brâncuși nr. 153</div>
            <div><i class="bi bi-clock"></i> Program: {formatSchedule(settings.hours)}</div>
            <div><i class="bi bi-telephone"></i> {settings.phone}</div>
          </div>
        </div>
      </section>

      {#if relatedProducts.length > 0}
        <section class="related-section">
          <div class="section-head">
            <h2>Produse similare disponibile</h2>
            <a href={categoryHref} class="btn btn-outline-primary btn-sm">Vezi categoria</a>
          </div>

          <div class="related-grid">
            {#each relatedProducts as relProduct (relProduct.id)}
              <ProductCard product={relProduct} />
            {/each}
          </div>
        </section>
      {/if}
  </div>
</div>

<style>
  .product-detail-page {
    background: var(--paper);
    min-height: 70vh;
  }

  .product-shell {
    display: grid;
    grid-template-columns: 1fr;
    gap: 28px;
    align-items: start;
  }

  @media (min-width: 992px) {
    .product-shell {
      grid-template-columns: minmax(0, 0.95fr) minmax(0, 1.05fr);
    }
  }

  .product-media {
    position: relative;
    overflow: hidden;
    border-radius: var(--radius-lg);
    background: #fff;
    border: 1px solid var(--line);
  }

  .product-shell.promoted .product-media,
  .product-shell.promoted .purchase-card {
    border-color: rgba(181, 42, 47, 0.45);
    box-shadow: inset 0 2px 0 0 var(--tomato);
  }

  .promo-pill {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    border-radius: var(--radius-sm);
    border: 1px solid rgba(255, 255, 255, 0.75);
    background: var(--tomato-ink);
    color: var(--paper);
    box-shadow: 0 10px 24px rgba(194, 37, 45, 0.28);
    padding: 0.42rem 0.78rem;
    font-size: 0.78rem;
    font-weight: 700;
    letter-spacing: 0.05em;
    text-transform: uppercase;
  }

  .stock-ribbon {
    position: absolute;
    left: 16px;
    top: 16px;
    display: inline-flex;
    align-items: center;
    gap: 8px;
    border-radius: var(--radius-sm);
    padding: 8px 12px;
    font-weight: 700;
  }

  .stock-ribbon--ok {
    color: var(--leaf-deep);
    background: rgba(255, 255, 255, 0.88);
    border: 1px solid rgba(25, 135, 84, 0.24);
  }

  .stock-ribbon--off {
    color: var(--clay);
    background: rgba(255, 255, 255, 0.9);
    border: 1px solid rgba(255, 193, 7, 0.35);
  }

  .product-info {
    min-width: 0;
  }

  .back-link {
    display: inline-flex;
    align-items: center;
    gap: 8px;
    color: rgba(0, 0, 0, 0.65);
    text-decoration: none;
    font-weight: 600;
    margin-bottom: 18px;
  }

  .top-pills {
    display: flex;
    gap: 8px;
    flex-wrap: wrap;
    align-items: center;
    margin-bottom: 12px;
  }

  .category-pill {
    display: inline-flex;
    align-items: center;
    gap: 8px;
    color: var(--cat-ink, var(--desaga-blue));
    background: var(--cat-bg, rgba(28, 26, 23, 0.04));
    border: 1px solid var(--cat-border, rgba(181, 42, 47, 0.25));
    border-radius: var(--radius-sm);
    padding: 7px 12px;
    font-weight: 700;
    text-decoration: none;
    transition: filter 0.12s ease;
  }

  .category-pill:hover,
  .category-pill:focus {
    filter: brightness(0.96);
  }


  .promo-pill {
    box-shadow: none;
    padding: 7px 12px;
  }

  h1 {
    margin: 0 0 0.8rem;
    color: var(--ink);
    font-weight: 700;
    letter-spacing: -0.05em;
  }

  .description {
    color: rgba(0, 0, 0, 0.68);
    font-size: 1.08rem;
    line-height: 1.65;
    margin-bottom: 20px;
  }

  .muted {
    opacity: 0.75;
  }

  .purchase-card {
    display: grid;
    gap: var(--space-4);
    border-radius: var(--radius);
    border: 1px solid var(--line-strong);
    background: var(--surface);
    padding: var(--space-4);
  }

  .price-label {
    color: var(--ink-3);
    font-size: var(--text-sm);
    font-weight: 600;
    margin-bottom: 2px;
  }

  .price {
    font-family: var(--font-display);
    color: var(--ink);
    font-weight: 700;
    font-size: 2rem;
    line-height: 1;
    font-variant-numeric: tabular-nums;
  }

  .product-shell.promoted .price {
    color: var(--tomato-ink);
  }

  .price span {
    font-size: 1rem;
    font-weight: 600;
    color: var(--ink-3);
  }

  .price-unit {
    margin-left: 4px;
    font-weight: 600;
  }

  .status-box {
    display: flex;
    gap: var(--space-3);
    padding: var(--space-3);
    border-radius: var(--radius);
    border: 1px solid var(--line);
    background: var(--paper-2);
    color: rgba(0, 0, 0, 0.75);
  }

  .status-box i {
    color: var(--desaga-blue);
    font-size: 1.2rem;
    margin-top: 1px;
  }

  .status-box strong,
  .status-box span {
    display: block;
  }

  .status-box span {
    font-size: 0.92rem;
    margin-top: 2px;
  }

  .quantity-row {
    display: flex;
    gap: 10px;
    flex-wrap: wrap;
    align-items: center;
  }

  .stepper {
    display: inline-flex;
    align-items: center;
    overflow: hidden;
    border-radius: var(--radius);
    border: 1px solid rgba(181, 42, 47, 0.32);
    background: rgba(28, 26, 23, 0.04);
  }

  .stepper button {
    width: 42px;
    height: 42px;
    border: 0;
    background: transparent;
    color: var(--desaga-blue);
    font-weight: 700;
  }

  .stepper button:disabled {
    opacity: 0.4;
    cursor: not-allowed;
  }

  .stepper span {
    min-width: 42px;
    height: 42px;
    display: grid;
    place-items: center;
    font-weight: 700;
    background: #fff;
    border-left: 1px solid rgba(181, 42, 47, 0.2);
    border-right: 1px solid rgba(181, 42, 47, 0.2);
  }

  .help-strip {
    display: grid;
    gap: 8px;
    margin-top: 16px;
    color: rgba(0, 0, 0, 0.66);
    font-weight: 700;
  }

  .help-strip div {
    display: flex;
    gap: 8px;
    align-items: center;
  }

  .help-strip i {
    color: var(--desaga-blue);
  }

  .related-section {
    margin-top: 54px;
  }

  .section-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    flex-wrap: wrap;
    margin-bottom: 18px;
  }

  .section-head h2 {
    margin: 0;
    font-weight: 700;
    color: var(--ink);
  }

  .related-grid {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(240px, 1fr));
    gap: 18px;
  }

  @media (max-width: 767.98px) {
    .related-grid {
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 10px;
    }
  }

  @media (max-width: 576px) {
    .purchase-card .btn,
    .quantity-row .btn {
      width: 100%;
    }

    .quantity-row {
      align-items: stretch;
    }

    .stepper {
      width: 100%;
      justify-content: space-between;
    }
  }
</style>