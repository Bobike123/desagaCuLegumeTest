<script lang="ts">
  import { formatMoney, formatCount } from '$lib/format';
  import { onMount } from 'svelte';
  import { isOrderOverdue } from '$lib/site-settings';
  import { siteSettings } from '$lib/stores/site-settings';

  type OrderItem = {
    id: string;
    orderNumber: string;
    customerFullName: string;
    customerEmail: string | null;
    customerPhone: string | null;
    total: number;
    currency: string;
    status: string;
    paymentStatus: string;
    fulfillmentStatus: string;
    createdAt: string;
    deliveryMethod?: 'pickup' | 'delivery';
    shippingAmount?: number;
    shippingAddress?: {
      fullName: string | null;
      line1: string | null;
      line2: string | null;
      city: string | null;
      region: string | null;
      postalCode: string | null;
    };
    notes?: string | null;
    items?: { productName: string; sku: string; quantity: number; unitPrice: number; lineTotal: number }[];
  };

  type Change = { status: string; paymentStatus?: string; fulfillmentStatus?: string };

  const sortOptions = [
    { value: 'newest', label: 'Cele mai noi' },
    { value: 'oldest', label: 'Cele mai vechi' },
    { value: 'total-desc', label: 'Total mare → mic' },
    { value: 'total-asc', label: 'Total mic → mare' },
  ];

  const statusLabels: Record<string, string> = {
    PENDING: 'În așteptare',
    PLACED: 'Nouă',
    PAID: 'Plătită',
    PROCESSING: 'În pregătire',
    SHIPPED: 'Expediată',
    DELIVERED: 'Ridicată',
    COMPLETED: 'Finalizată',
    CANCELLED: 'Anulată',
    REFUNDED: 'Rambursată',
  };

  // Mirrors assert_order_transition() in supabase/apply_missing_cloud_migrations.sql:
  // each status offers only the one forward step (and cancel) the database accepts.
  const confirmStep = { label: 'Confirmă', icon: 'bi-check2-circle', done: 'confirmată.' };
  const pickedUpStep = { label: 'Ridicată și plătită', icon: 'bi-bag-check', done: 'ridicată și plătită.' };
  const pickedUp: Change = { status: 'DELIVERED', paymentStatus: 'PAID', fulfillmentStatus: 'FULFILLED' };
  const nextStep: Record<string, { label: string; icon: string; done: string; change: Change } | undefined> = {
    PENDING: { ...confirmStep, change: { status: 'PLACED' } },
    PLACED: { ...confirmStep, change: { status: 'PROCESSING' } },
    PAID: { ...confirmStep, change: { status: 'PROCESSING' } },
    PROCESSING: { ...pickedUpStep, change: pickedUp },
    SHIPPED: { ...pickedUpStep, change: pickedUp },
  };
  const cancellable = new Set(['PENDING', 'PLACED', 'PAID', 'PROCESSING', 'SHIPPED']);

  let items: OrderItem[] = [];
  let loading = true;
  let loadingMore = false;
  let error = '';
  let successMessage = '';
  let searchQuery = '';
  let sort = 'newest';
  let page = 1;
  let hasMore = false;
  let busyId = '';
  let openId = '';
  let latestRequest = 0;
  const pageLimit = 50;

  function pillClass(status: string) {
    if (['COMPLETED', 'DELIVERED'].includes(status)) return 'good';
    if (['CANCELLED', 'REFUNDED'].includes(status)) return 'bad';
    if (status === 'PLACED') return 'fresh';
    return 'warn';
  }

  const summary = (item: OrderItem) =>
    (item.items ?? []).map((line) => `${line.quantity}× ${line.productName}`).join(', ');

  async function loadOrders(reset = true) {
    const request = ++latestRequest;
    if (reset) {
      page = 1;
      loading = true;
    } else {
      loadingMore = true;
    }
    error = '';
    try {
      const params = new URLSearchParams({ limit: String(pageLimit), page: String(page) });
      if (searchQuery.trim()) params.set('q', searchQuery.trim());
      params.set('sort', sort);
      const res = await fetch(`/api/orders?${params.toString()}`);
      const data = await res.json().catch(() => ({}));
      if (request !== latestRequest) return; // a newer tab/search superseded this response
      if (!res.ok) throw new Error(data?.error ?? 'Nu am putut încărca comenzile.');
      const nextItems = Array.isArray(data?.items) ? data.items : [];
      items = reset ? nextItems : [...items, ...nextItems];
      hasMore = Boolean(data?.page?.hasMore);
    } catch (err) {
      if (request !== latestRequest) return;
      error = err instanceof Error ? err.message : 'Nu am putut încărca comenzile.';
    } finally {
      if (request === latestRequest) {
        loading = false;
        loadingMore = false;
      }
    }
  }

  function changeSort() {
    openId = '';
    void loadOrders();
  }

  async function loadMore() {
    if (loadingMore || !hasMore) return;
    page += 1;
    await loadOrders(false);
  }

  function orderMatches(item: OrderItem, query: string) {
    const q = query.trim().toLowerCase();
    if (!q) return true;
    return `${item.orderNumber} ${item.customerFullName ?? ''} ${item.customerEmail ?? ''} ${item.customerPhone ?? ''}`
      .toLowerCase()
      .includes(q);
  }

  $: filteredItems = items.filter((item) => orderMatches(item, searchQuery));

  function flash(message: string) {
    successMessage = message;
    setTimeout(() => (successMessage = ''), 3000);
  }

  async function applyChange(item: OrderItem, change: Change, done: string) {
    if (busyId) return;
    busyId = item.id;
    error = '';
    successMessage = '';
    try {
      const res = await fetch(`/api/orders/${item.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(change),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        error = data?.error ?? 'Nu am putut salva comanda.';
        // 409: another admin or tab already moved this order, so refresh.
        if (res.status === 409) void loadOrders();
        return;
      }
      // Take only the status fields: the PATCH response has no items or delivery data.
      const saved = {
        status: data.item.status,
        paymentStatus: data.item.paymentStatus,
        fulfillmentStatus: data.item.fulfillmentStatus,
      };
      items = items.map((row) => (row.id === item.id ? { ...row, ...saved } : row));
      flash(`Comanda #${item.orderNumber}: ${done}`);
    } catch {
      error = 'Nu am putut salva comanda. Verifică conexiunea.';
    } finally {
      busyId = '';
    }
  }

  function cancelOrder(item: OrderItem) {
    if (!confirm(`Anulezi comanda #${item.orderNumber} a lui ${item.customerFullName}? Nu se mai poate reveni.`)) return;
    void applyChange(
      item,
      { status: 'CANCELLED', ...(item.paymentStatus === 'PENDING' ? { paymentStatus: 'CANCELLED' } : {}) },
      'anulată.'
    );
  }

  // The server only deletes cancelled orders, so a live order can't be removed by mistake.
  async function deleteOrder(item: OrderItem) {
    if (busyId) return;
    if (!confirm(`Ștergi definitiv comanda #${item.orderNumber}? Nu se poate anula.`)) return;
    busyId = item.id;
    error = '';
    successMessage = '';
    try {
      const res = await fetch(`/api/orders/${item.id}`, { method: 'DELETE' });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        error = data?.error ?? 'Nu am putut șterge comanda.';
        if (res.status === 409) void loadOrders();
        return;
      }
      items = items.filter((row) => row.id !== item.id);
      flash(`Comanda #${item.orderNumber} a fost ștearsă.`);
    } catch {
      error = 'Nu am putut șterge comanda. Verifică conexiunea.';
    } finally {
      busyId = '';
    }
  }

  onMount(() => loadOrders());
</script>

<svelte:head>
  <title>Comenzi - Admin DeSaga</title>
</svelte:head>

<div class="admin-page">
  <header class="topbar">
    <h1>Comenzi</h1>
    <button class="refresh" on:click={() => loadOrders()} disabled={loading}>
      <i class="bi bi-arrow-clockwise"></i>
      <span>{loading ? 'Se încarcă…' : 'Reîncarcă'}</span>
    </button>
  </header>

  {#if error}
    <div class="notice danger" role="alert">
      <i class="bi bi-exclamation-triangle"></i>
      <span>{error}</span>
    </div>
  {/if}

  {#if successMessage}
    <div class="notice success" role="status">
      <i class="bi bi-check-circle"></i>
      <span>{successMessage}</span>
    </div>
  {/if}

  <section class="toolbar">
    <label class="searchBox" aria-label="Caută comenzi">
      <i class="bi bi-search" aria-hidden="true"></i>
      <input
        type="search"
        placeholder="Caută #comandă, client, telefon sau email"
        bind:value={searchQuery}
        on:keydown={(event) => {
          if (event.key === 'Enter') void loadOrders();
        }}
      />
    </label>
    <select bind:value={sort} on:change={changeSort} aria-label="Sortează comenzile">
      {#each sortOptions as option}
        <option value={option.value}>{option.label}</option>
      {/each}
    </select>
    <span class="count">{loading ? '…' : formatCount(filteredItems.length, 'comandă', 'comenzi')}</span>
  </section>

  {#if loading}
    <section class="stateCard">
      <span class="spinner" aria-hidden="true"></span>
      <strong>Se încarcă comenzile…</strong>
    </section>
  {:else if items.length === 0}
    <section class="emptyCard">
      <i class="bi bi-receipt"></i>
      <h2>Nu sunt comenzi</h2>
      <p>Comenzile noi vor apărea aici după plasare.</p>
    </section>
  {:else if filteredItems.length === 0}
    <section class="emptyCard">
      <i class="bi bi-search"></i>
      <h2>Nu am găsit comenzi</h2>
      <p>Schimbă termenul de căutare.</p>
    </section>
  {:else}
    <ul class="list" aria-label="Lista comenzilor">
      {#each filteredItems as item (item.id)}
        {@const step = nextStep[item.status]}
        {@const open = openId === item.id}
        <li class:open>
          <div class="orow">
            <button class="main" type="button" aria-expanded={open} on:click={() => (openId = open ? '' : item.id)}>
              <span class="who">
                <strong>#{item.orderNumber} · {item.customerFullName}</strong>
                <small>
                  {new Date(item.createdAt).toLocaleString('ro-RO', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}
                  {#if summary(item)} · {summary(item)}{/if}
                  {#if isOrderOverdue(item.status, item.createdAt, $siteSettings.orderResponseHours)}
                    <b class="late">Întârziată</b>
                  {/if}
                </small>
              </span>
            </button>

            {#if item.customerPhone}
              <a class="call" href={`tel:${item.customerPhone.replace(/[^\d+]/g, '')}`} aria-label={`Sună ${item.customerFullName}`}>
                <i class="bi bi-telephone" aria-hidden="true"></i>
                <span>{item.customerPhone}</span>
              </a>
            {:else}
              <span class="gap"></span>
            {/if}

            <strong class="total">{formatMoney(item.total, item.currency)}</strong>
            <em class={`stat ${pillClass(item.status)}`}>{statusLabels[item.status] ?? item.status}</em>

            {#if step}
              <button class="act" type="button" disabled={busyId === item.id} on:click={() => applyChange(item, step.change, step.done)}>
                <i class={`bi ${step.icon}`} aria-hidden="true"></i>
                {busyId === item.id ? 'Se salvează…' : step.label}
              </button>
            {:else}
              <span class="gap"></span>
            {/if}

            <button class="chev" type="button" aria-label={open ? 'Închide detaliile' : 'Deschide detaliile'} aria-expanded={open} on:click={() => (openId = open ? '' : item.id)}>
              <i class={`bi ${open ? 'bi-chevron-up' : 'bi-chevron-down'}`}></i>
            </button>
          </div>

          {#if open}
            <div class="panelIn">
              {#if item.items?.length}
                <ul class="lines">
                  {#each item.items as line}
                    <li>
                      <span>{line.quantity} × {line.productName}</span>
                      <span>{formatMoney(line.lineTotal, item.currency)}</span>
                    </li>
                  {/each}
                </ul>
              {/if}

              {#if item.customerEmail}
                <p class="meta"><i class="bi bi-envelope" aria-hidden="true"></i> {item.customerEmail}</p>
              {/if}

              {#if item.deliveryMethod === 'delivery' && item.shippingAddress}
                <p class="meta">
                  <i class="bi bi-truck" aria-hidden="true"></i>
                  Livrare: {item.shippingAddress.line1}{item.shippingAddress.line2 ? `, ${item.shippingAddress.line2}` : ''},
                  {item.shippingAddress.postalCode}
                  {item.shippingAddress.city}{item.shippingAddress.region ? `, ${item.shippingAddress.region}` : ''}
                  · transport {formatMoney(item.shippingAmount ?? 0, item.currency)}
                </p>
              {:else}
                <p class="meta"><i class="bi bi-shop" aria-hidden="true"></i> Ridicare din rulotă · plată cash</p>
              {/if}

              {#if item.notes}
                <p class="note"><i class="bi bi-chat-left-text" aria-hidden="true"></i> {item.notes}</p>
              {/if}

              {#if cancellable.has(item.status)}
                <button class="danger" type="button" disabled={busyId === item.id} on:click={() => cancelOrder(item)}>Anulează comanda</button>
              {:else if item.status === 'CANCELLED'}
                <button class="danger" type="button" disabled={busyId === item.id} on:click={() => deleteOrder(item)}>
                  <i class="bi bi-trash3" aria-hidden="true"></i> Șterge definitiv
                </button>
              {/if}
            </div>
          {/if}
        </li>
      {/each}
    </ul>
    {#if hasMore}
      <div class="loadMore">
        <button class="refresh" type="button" on:click={loadMore} disabled={loadingMore}>
          <i class={`bi ${loadingMore ? 'bi-arrow-repeat' : 'bi-plus-circle'}`}></i>
          <span>{loadingMore ? 'Se încarcă…' : 'Încarcă mai multe'}</span>
        </button>
      </div>
    {/if}
  {/if}
</div>

<style>
  .refresh {
    min-height: 46px;
    border: 1px solid var(--line);
    border-radius: var(--radius-sm);
    padding: 0 18px;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 9px;
    font-weight: 700;
    cursor: pointer;
    background: var(--surface);
    color: var(--ink);
  }

  .refresh:disabled {
    opacity: 0.6;
  }

  .toolbar {
    margin-bottom: 14px;
    display: grid;
    grid-template-columns: minmax(240px, 1fr) auto auto;
    gap: 10px;
    align-items: center;
  }

  .toolbar select {
    min-height: 48px;
    padding: 0 12px;
    border: 1px solid var(--line);
    border-radius: var(--radius-sm);
    background: var(--surface);
    color: var(--ink);
    font: inherit;
    font-size: max(16px, 1rem);
    font-weight: 600;
  }

  .searchBox > input {
    min-height: 48px;
    font-size: max(16px, 1rem); /* below 16px iOS zooms the page on focus */
  }

  .count {
    color: var(--muted);
    font-weight: 700;
    white-space: nowrap;
  }

  .toolbar,
  .list {
    max-width: 1040px;
  }

  .list {
    list-style: none;
    margin: 0;
    padding: 0;
    border: 1px solid var(--line);
    border-radius: var(--radius-lg);
    background: var(--surface);
    overflow: hidden;
  }

  .list > li + li {
    border-top: 1px solid var(--line);
  }

  .list > li.open {
    background: #fffef9;
  }

  /* Not ".row": Bootstrap's global .row has negative margins. */
  .orow {
    display: grid;
    grid-template-columns: minmax(0, 1fr) auto auto auto auto 44px;
    align-items: center;
    gap: 10px;
    padding: 6px 8px 6px 14px;
  }

  .main {
    min-width: 0;
    min-height: 52px;
    padding: 0;
    border: 0;
    background: transparent;
    color: var(--ink);
    font: inherit;
    text-align: left;
    cursor: pointer;
  }

  .who {
    display: grid;
    min-width: 0;
  }

  .who strong,
  .who small {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .who small {
    color: var(--muted);
  }

  .call {
    min-height: 44px;
    display: inline-flex;
    align-items: center;
    gap: 6px;
    color: var(--accent);
    font-weight: 700;
    text-decoration: none;
    white-space: nowrap;
  }

  .total {
    font-variant-numeric: tabular-nums;
    white-space: nowrap;
  }

  .stat {
    padding: 3px 10px;
    border-radius: var(--radius-sm);
    font-style: normal;
    font-size: 0.78rem;
    font-weight: 700;
    white-space: nowrap;
  }

  .stat.good { background: #e7f7dd; color: #25631c; }
  .stat.warn { background: #fff1c2; color: #7a5200; }
  .stat.bad { background: #ffe2e2; color: #842029; }
  .stat.fresh { background: #dbeafe; color: #1e3a8a; }

  .late {
    padding: 1px 8px;
    border-radius: var(--radius-sm);
    background: #ffe2e2;
    color: #842029;
  }

  .act {
    min-height: 44px;
    padding: 0 14px;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 8px;
    border: 0;
    border-radius: var(--radius-sm);
    background: var(--accent);
    color: #fffdf7;
    font: inherit;
    font-weight: 700;
    white-space: nowrap;
    cursor: pointer;
  }

  .act:disabled,
  .danger:disabled {
    opacity: 0.6;
    cursor: progress;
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

  .panelIn {
    display: grid;
    gap: 10px;
    padding: 10px 14px 14px;
    border-top: 1px dashed var(--line);
  }

  .lines {
    list-style: none;
    margin: 0;
    padding: 0;
    display: grid;
    gap: 4px;
  }

  .lines li {
    display: flex;
    justify-content: space-between;
    gap: 12px;
  }

  .lines li span:last-child {
    font-variant-numeric: tabular-nums;
    white-space: nowrap;
  }

  .meta,
  .note {
    margin: 0;
    color: var(--muted);
  }

  .note {
    padding: 10px 12px;
    border-radius: var(--radius-sm);
    background: #fff1c2;
    color: #7a5200;
  }

  .danger {
    justify-self: start;
    min-height: 44px;
    padding: 0 16px;
    display: inline-flex;
    align-items: center;
    gap: 8px;
    border: 1px solid var(--line);
    border-radius: var(--radius-sm);
    background: transparent;
    color: #842029;
    font: inherit;
    font-weight: 700;
    cursor: pointer;
  }

  .loadMore {
    display: flex;
    justify-content: center;
    margin-top: 16px;
  }

  /* Phone: who + chevron, then phone / total, then status / main action. */
  @media (max-width: 760px) {
    .gap {
      display: none;
    }

    .orow {
      grid-template-columns: minmax(0, 1fr) auto 44px;
      grid-template-areas:
        'main main chev'
        'call total total'
        'stat act act';
      row-gap: 6px;
    }

    .main {
      grid-area: main;
    }

    .call {
      grid-area: call;
    }

    .total {
      grid-area: total;
      justify-self: end;
    }

    .stat {
      grid-area: stat;
      justify-self: start;
    }

    .act {
      grid-area: act;
      justify-self: end;
    }

    .chev {
      grid-area: chev;
    }

    .toolbar {
      grid-template-columns: 1fr;
    }

    .topbar .refresh {
      width: 100%;
    }
  }
</style>
