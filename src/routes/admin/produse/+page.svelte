<script lang="ts">
  import { formatCount } from '$lib/format';
  import { onMount } from 'svelte';
  import ProductEditor from '$lib/components/admin/ProductEditor.svelte';
  import ProductListRow from '$lib/components/admin/ProductListRow.svelte';

  type ProductItem = {
    id: string;
    sku?: string;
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

  let items: ProductItem[] = [];
  let loading = true;
  let error = '';
  let notice = '';
  let searchQuery = '';
  let openId = ''; // id of the expanded row, or 'new'

  function flash(message: string) {
    notice = message;
    setTimeout(() => (notice = ''), 2800);
  }

  async function loadItems() {
    loading = true;
    error = '';
    try {
      const res = await fetch('/api/products?limit=100');
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data?.error ?? 'Eroare la încărcarea produselor');
      items = Array.isArray(data?.items) ? (data.items as ProductItem[]) : [];
    } catch (err) {
      error = err instanceof Error ? err.message : 'Eroare la încărcare';
    } finally {
      loading = false;
    }
  }

  function merge(id: string, fields: Partial<ProductItem>) {
    items = items.map((row) => (row.id === id ? { ...row, ...fields } : row));
  }

  function toggle(id: string) {
    openId = openId === id ? '' : id;
  }

  async function done(message: string) {
    openId = '';
    flash(message);
    await loadItems();
  }

  onMount(loadItems);

  $: filtered = items.filter((item) => {
    const q = searchQuery.trim().toLowerCase();
    return !q || `${item.name} ${item.sku ?? ''} ${item.category}`.toLowerCase().includes(q);
  });
</script>

<svelte:head>
  <title>Produse - Admin DeSaga</title>
</svelte:head>

<div class="admin-page">
  <header class="topbar">
    <h1>Produse</h1>
    <button class="add" type="button" on:click={() => toggle('new')}>
      <i class="bi bi-plus-lg"></i> Produs nou
    </button>
  </header>

  {#if notice}
    <div class="notice success" role="status"><i class="bi bi-check-circle"></i>{notice}</div>
  {/if}
  {#if error}
    <div class="notice danger" role="alert"><i class="bi bi-exclamation-triangle"></i>{error}</div>
  {/if}

  <section class="toolbar">
    <label class="searchBox" aria-label="Caută produse">
      <i class="bi bi-search" aria-hidden="true"></i>
      <input type="search" placeholder="Caută produs, SKU sau categorie" bind:value={searchQuery} />
    </label>
    <span class="count">{loading ? '…' : formatCount(filtered.length, 'produs', 'produse')}</span>
  </section>

  {#if openId === 'new'}
    <section class="sheet" aria-label="Produs nou">
      <h2>Produs nou</h2>
      <ProductEditor on:saved={() => done('Produsul a fost adăugat.')} on:close={() => (openId = '')} />
    </section>
  {/if}

  {#if loading}
    <section class="stateCard"><span class="spinner" aria-hidden="true"></span><strong>Se încarcă produsele…</strong></section>
  {:else if filtered.length === 0}
    <section class="emptyCard">
      <i class="bi bi-box-seam"></i>
      <h2>Niciun produs</h2>
      <p>Schimbă căutarea sau adaugă un produs nou.</p>
    </section>
  {:else}
    <ul class="list" aria-label="Lista produselor">
      {#each filtered as item (item.id)}
        <li class:open={openId === item.id}>
          <ProductListRow
            {item}
            open={openId === item.id}
            on:toggle={() => toggle(item.id)}
            on:changed={(event) => merge(item.id, event.detail)}
            on:error={(event) => (error = event.detail)}
          />
          {#if openId === item.id}
            <div class="panelIn">
              <ProductEditor
                id={item.id}
                on:saved={() => done('Produsul a fost salvat.')}
                on:deleted={() => done('Produsul a fost șters.')}
                on:close={() => (openId = '')}
              />
            </div>
          {/if}
        </li>
      {/each}
    </ul>
  {/if}
</div>

<style>
  .add {
    min-height: 48px;
    padding: 0 18px;
    border: 0;
    border-radius: var(--radius-sm);
    display: inline-flex;
    align-items: center;
    gap: 8px;
    background: var(--accent);
    color: #fffdf7;
    font-weight: 700;
    cursor: pointer;
  }

  .toolbar {
    margin-bottom: 14px;
    display: grid;
    grid-template-columns: minmax(0, 1fr) auto;
    gap: 10px;
    align-items: center;
  }

  .searchBox > input {
    min-height: 48px;
    font-size: max(16px, 1rem);
  }

  .count {
    color: var(--muted);
    font-weight: 700;
    white-space: nowrap;
  }

  .toolbar,
  .sheet,
  .list {
    max-width: 1040px;
  }

  .sheet,
  .list {
    border: 1px solid var(--line);
    border-radius: var(--radius-lg);
    background: var(--surface);
  }

  .sheet {
    margin-bottom: 14px;
    padding: 16px;
  }

  .sheet h2 {
    margin: 0 0 12px;
    font-size: 1.1rem;
  }

  .list {
    list-style: none;
    margin: 0;
    padding: 0;
    overflow: hidden;
  }

  .list li + li {
    border-top: 1px solid var(--line);
  }

  .list li.open {
    background: #fffef9;
  }

  .panelIn {
    padding: 4px 14px 14px;
    border-top: 1px dashed var(--line);
  }

  @media (max-width: 640px) {
    .toolbar {
      grid-template-columns: 1fr;
    }

    .add {
      width: 100%;
      justify-content: center;
    }
  }
</style>
