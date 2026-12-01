<script lang="ts">
  import { createEventDispatcher } from 'svelte';
  import { fallbackImage, PLACEHOLDER_IMAGE } from '$lib/images';

  type Item = {
    id: string;
    name: string;
    category: string;
    price: number;
    stock_quantity: number;
    promotion_label?: string;
    status?: string;
    in_stock: boolean;
    measure_unit?: string | null;
    image_url?: string | null;
  };

  export let item: Item;
  export let open = false;

  const dispatch = createEventDispatcher<{
    toggle: void;
    changed: Partial<Item>;
    error: string;
  }>();

  const STATUS_LABELS: Record<string, string> = {
    OUT_OF_STOCK: 'Epuizat',
    DISCONTINUED: 'Scos din ofertă',
    DRAFT: 'Draft',
  };

  let stock = item.stock_quantity;
  let price = item.price;
  let saving = false;
  let timer: ReturnType<typeof setTimeout> | undefined;

  // Re-sync only when the saved value changes, so typing is never overwritten.
  $: stock = item.stock_quantity;
  $: price = item.price;

  $: status = String(item.status ?? '').toUpperCase() || (item.in_stock ? 'ACTIVE' : 'OUT_OF_STOCK');
  $: label = String(item.promotion_label ?? 'NONE').toUpperCase();
  $: isNew = label === 'NOU' || label === 'NOU_PROMOTIE';
  $: isSale = label === 'PROMOTIE' || label === 'NOU_PROMOTIE';
  $: unit = item.measure_unit === 'PER_BUC' ? 'buc' : 'kg';

  const labelFor = (nou: boolean, sale: boolean) =>
    nou && sale ? 'NOU_PROMOTIE' : nou ? 'NOU' : sale ? 'PROMOTIE' : 'NONE';

  // Optimistic: show the change at once, roll back and report if the server refuses.
  async function patch(body: Record<string, unknown>, optimistic: Partial<Item>) {
    const before: Partial<Item> = {};
    for (const key of Object.keys(optimistic) as (keyof Item)[]) (before as any)[key] = item[key];
    dispatch('changed', optimistic);
    saving = true;
    try {
      const res = await fetch(`/api/products/${item.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data?.error ?? 'Nu s-a putut salva.');
    } catch (err) {
      dispatch('changed', before);
      stock = item.stock_quantity;
      price = item.price;
      dispatch('error', `${item.name}: ${err instanceof Error ? err.message : 'Nu s-a putut salva.'}`);
    } finally {
      saving = false;
    }
  }

  function saveStock() {
    clearTimeout(timer);
    const next = Math.max(0, Math.round(Number(stock)));
    if (!Number.isFinite(next)) {
      stock = item.stock_quantity;
      return;
    }
    stock = next;
    if (next !== item.stock_quantity) void patch({ stock_quantity: next }, { stock_quantity: next });
  }

  // − / + taps are batched, so five quick taps send one request.
  function bump(delta: number) {
    stock = Math.max(0, Math.round(Number(stock) || 0) + delta);
    clearTimeout(timer);
    timer = setTimeout(saveStock, 700);
  }

  function savePrice() {
    const next = Number(price);
    if (!Number.isFinite(next) || next < 0) {
      price = item.price;
      return;
    }
    if (next !== item.price) void patch({ price: next }, { price: next });
  }

  const setOnSite = () => {
    const next = status === 'ACTIVE' ? 'DRAFT' : 'ACTIVE';
    void patch({ status: next }, { status: next, in_stock: next === 'ACTIVE' });
  };
  const setNew = () => {
    const next = labelFor(!isNew, isSale);
    void patch({ promotion_label: next }, { promotion_label: next });
  };
  const setSale = () => {
    const next = labelFor(isNew, !isSale);
    void patch({ promotion_label: next }, { promotion_label: next });
  };
</script>

<div class="prow" class:off={status !== 'ACTIVE'} class:open>
  <button class="main" type="button" aria-expanded={open} on:click={() => dispatch('toggle')}>
    <img src={item.image_url || PLACEHOLDER_IMAGE} alt="" loading="lazy" on:error={fallbackImage} />
    <span class="name">
      <strong>{item.name}</strong>
      <small>
        {item.category}
        {#if STATUS_LABELS[status]}<b class="tag">{STATUS_LABELS[status]}</b>{/if}
      </small>
    </span>
  </button>

  <label class="price">
    <input
      type="number"
      inputmode="decimal"
      step="0.01"
      min="0"
      bind:value={price}
      aria-label={`Preț ${item.name}`}
      on:blur={savePrice}
      on:keydown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
    />
    <span>lei/{unit}</span>
  </label>

  <div class="stock" class:zero={Number(stock) <= 0}>
    <button type="button" aria-label="Scade stocul" disabled={Number(stock) <= 0} on:click={() => bump(-1)}>−</button>
    <input
      type="number"
      inputmode="numeric"
      min="0"
      bind:value={stock}
      aria-label={`Stoc ${item.name}`}
      on:blur={saveStock}
      on:keydown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
    />
    <button type="button" aria-label="Crește stocul" on:click={() => bump(1)}>+</button>
  </div>

  <div class="flags" role="group" aria-label={`Setări rapide ${item.name}`}>
    <button type="button" role="switch" aria-checked={status === 'ACTIVE'} class:on={status === 'ACTIVE'} on:click={setOnSite}>Pe site</button>
    <button type="button" role="switch" aria-checked={isNew} class:on={isNew} on:click={setNew}>NOU</button>
    <button type="button" role="switch" aria-checked={isSale} class:on={isSale} on:click={setSale}>Reducere</button>
  </div>

  <button class="chev" type="button" aria-label={open ? 'Închide detaliile' : 'Deschide detaliile'} aria-expanded={open} on:click={() => dispatch('toggle')}>
    {#if saving}<span class="spinner" aria-hidden="true"></span>{:else}<i class={`bi ${open ? 'bi-chevron-up' : 'bi-chevron-down'}`}></i>{/if}
  </button>
</div>

<style>
  .prow {
    display: grid;
    grid-template-columns: minmax(0, 1fr) auto auto auto 44px;
    align-items: center;
    gap: 10px;
    padding: 6px 8px 6px 10px;
  }

  .prow.off .main {
    opacity: 0.55;
  }

  .main {
    min-width: 0;
    min-height: 52px;
    padding: 0;
    display: flex;
    align-items: center;
    gap: 10px;
    border: 0;
    background: transparent;
    color: var(--ink);
    font: inherit;
    text-align: left;
    cursor: pointer;
  }

  .main img {
    flex: none;
    width: 44px;
    height: 44px;
    object-fit: cover;
    border: 1px solid var(--line);
    border-radius: var(--radius-sm);
    background: #f3eee2;
  }

  .name {
    display: grid;
    min-width: 0;
  }

  .name strong {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .name small {
    color: var(--muted);
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .tag {
    margin-left: 6px;
    padding: 1px 6px;
    border-radius: var(--radius-sm);
    background: #ece8dd;
    color: #5b5f52;
    font-size: 0.72rem;
  }

  input[type='number'] {
    min-height: 40px;
    border: 1px solid var(--line);
    border-radius: var(--radius-sm);
    background: #fff;
    color: var(--ink);
    font: inherit;
    font-size: max(16px, 1rem); /* below 16px iOS zooms the page on focus */
    font-weight: 700;
    font-variant-numeric: tabular-nums;
    text-align: right;
    padding: 0 8px;
  }

  .price {
    display: flex;
    align-items: center;
    gap: 6px;
    color: var(--muted);
    font-size: 0.78rem;
    white-space: nowrap;
  }

  .price input {
    width: 84px;
  }

  .stock {
    display: flex;
    align-items: center;
  }

  .stock input {
    width: 60px;
    border-radius: 0;
    text-align: center;
    -moz-appearance: textfield;
    appearance: textfield;
  }

  .stock input::-webkit-outer-spin-button,
  .stock input::-webkit-inner-spin-button {
    -webkit-appearance: none;
    margin: 0;
  }

  .stock.zero input {
    color: #842029;
    border-color: #e2a9a9;
  }

  .stock button {
    width: 40px;
    min-height: 40px;
    border: 1px solid var(--line);
    background: var(--surface);
    color: var(--ink);
    font: inherit;
    font-size: 1.2rem;
    font-weight: 700;
    cursor: pointer;
  }

  .stock button:first-child {
    border-radius: var(--radius-sm) 0 0 var(--radius-sm);
  }

  .stock button:last-child {
    border-radius: 0 var(--radius-sm) var(--radius-sm) 0;
  }

  .stock button:disabled {
    opacity: 0.4;
    cursor: not-allowed;
  }

  .flags {
    display: flex;
    gap: 6px;
  }

  .flags button {
    min-height: 40px;
    padding: 0 12px;
    border: 1px solid var(--line);
    border-radius: var(--radius-sm);
    background: var(--surface);
    color: var(--muted);
    font: inherit;
    font-size: 0.85rem;
    font-weight: 700;
    cursor: pointer;
  }

  .flags button.on {
    background: var(--accent);
    border-color: var(--accent);
    color: #fffdf7;
  }

  .chev {
    width: 44px;
    height: 44px;
    display: grid;
    place-items: center;
    border: 0;
    background: transparent;
    color: var(--muted);
    cursor: pointer;
  }

  @media (pointer: coarse) {
    .stock button,
    .stock input,
    .price input,
    .flags button {
      min-height: 44px;
    }
  }

  /* Phone: name row, then price + stock, then the three switches. */
  @media (max-width: 760px) {
    .prow {
      grid-template-columns: minmax(0, 1fr) auto 44px;
      grid-template-areas:
        'main main chev'
        'price stock stock'
        'flags flags flags';
      row-gap: 8px;
    }

    .main {
      grid-area: main;
    }

    .price {
      grid-area: price;
    }

    .stock {
      grid-area: stock;
      justify-self: end;
    }

    .flags {
      grid-area: flags;
    }

    .flags button {
      flex: 1;
    }

    .chev {
      grid-area: chev;
    }
  }
</style>
