<script lang="ts">
  import { onMount } from 'svelte';

  type HorecaRequest = {
    id: string;
    businessName: string;
    contactName: string;
    phone: string;
    email: string | null;
    businessType: string | null;
    city: string | null;
    address: string | null;
    productsNeeded: string;
    estimatedQuantity: string | null;
    frequency: string | null;
    preferredContact: string;
    message: string | null;
    status: string;
    adminNote: string | null;
    createdAt: string;
    updatedAt: string;
  };

  const statusLabels: Record<string, string> = {
    NEW: 'Nouă',
    CONTACTED: 'Contactată',
    OFFER_SENT: 'Ofertă trimisă',
    CLOSED: 'Închisă',
  };

  // One forward step per status, so the usual flow is a single tap from the list.
  const nextStep: Record<string, { label: string; status: string; icon: string } | undefined> = {
    NEW: { label: 'Contactat', status: 'CONTACTED', icon: 'bi-telephone-outbound' },
    CONTACTED: { label: 'Ofertă trimisă', status: 'OFFER_SENT', icon: 'bi-send' },
    OFFER_SENT: { label: 'Închide', status: 'CLOSED', icon: 'bi-check2-circle' },
  };

  let items: HorecaRequest[] = [];
  let loading = true;
  let busyId = '';
  let error = '';
  let success = '';
  let query = '';
  let openId = '';
  let noteDraft = '';

  const dateFormat = new Intl.DateTimeFormat('ro-RO', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });

  function formatDate(value: string) {
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? '-' : dateFormat.format(date);
  }

  function pillClass(status: string) {
    if (status === 'NEW') return 'fresh';
    if (status === 'CONTACTED' || status === 'OFFER_SENT') return 'warn';
    return 'neutral';
  }

  function flash(message: string) {
    success = message;
    setTimeout(() => (success = ''), 3000);
  }

  async function loadItems() {
    loading = true;
    error = '';
    try {
      const res = await fetch('/api/horeca?limit=100');
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data?.error ?? 'Nu am putut încărca cererile HORECA.');
      items = Array.isArray(data?.items) ? data.items : [];
    } catch (err) {
      error = err instanceof Error ? err.message : 'Nu am putut încărca cererile HORECA.';
    } finally {
      loading = false;
    }
  }

  function toggle(item: HorecaRequest) {
    openId = openId === item.id ? '' : item.id;
    noteDraft = item.adminNote ?? '';
  }

  async function update(item: HorecaRequest, status: string, note?: string) {
    if (busyId) return;
    busyId = item.id;
    error = '';
    success = '';
    try {
      const res = await fetch('/api/horeca', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: item.id, status, adminNote: note ?? item.adminNote ?? '' }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data?.error ?? 'Nu am putut actualiza cererea.');
      const updated = data.item as HorecaRequest;
      items = items.map((row) => (row.id === updated.id ? updated : row));
      flash(`${item.businessName}: ${statusLabels[updated.status] ?? updated.status}.`);
    } catch (err) {
      error = err instanceof Error ? err.message : 'Nu am putut actualiza cererea.';
    } finally {
      busyId = '';
    }
  }

  // Open requests first, closed ones at the bottom; newest first inside each group.
  $: sorted = items
    .filter((item) => {
      const q = query.trim().toLowerCase();
      if (!q) return true;
      return `${item.businessName} ${item.contactName} ${item.phone} ${item.email ?? ''} ${item.city ?? ''} ${item.productsNeeded}`
        .toLowerCase()
        .includes(q);
    })
    .slice()
    .sort(
      (a, b) =>
        Number(a.status === 'CLOSED') - Number(b.status === 'CLOSED') ||
        new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    );

  onMount(loadItems);
</script>

<svelte:head>
  <title>Cereri HORECA - Admin DeSaga</title>
</svelte:head>

<div class="admin-page">
  <header class="topbar">
    <h1>HORECA</h1>
    <button class="refresh" on:click={loadItems} disabled={loading}>
      <i class="bi bi-arrow-clockwise"></i> {loading ? 'Se încarcă…' : 'Reîncarcă'}
    </button>
  </header>

  {#if error}
    <div class="notice danger" role="alert"><i class="bi bi-exclamation-triangle"></i><span>{error}</span></div>
  {/if}
  {#if success}
    <div class="notice success" role="status"><i class="bi bi-check-circle"></i><span>{success}</span></div>
  {/if}

  <section class="toolbar">
    <label class="searchBox" aria-label="Caută cereri">
      <i class="bi bi-search" aria-hidden="true"></i>
      <input type="search" placeholder="Caută firmă, contact, telefon, oraș sau produse" bind:value={query} />
    </label>
    <span class="count">{loading ? '…' : sorted.length} cereri</span>
  </section>

  {#if loading}
    <section class="stateCard"><span class="spinner" aria-hidden="true"></span><strong>Se încarcă cererile…</strong></section>
  {:else if sorted.length === 0}
    <section class="emptyCard">
      <i class="bi bi-shop"></i>
      <h2>Nicio cerere</h2>
      <p>Cererile de ofertă de la restaurante și magazine apar aici.</p>
    </section>
  {:else}
    <ul class="list" aria-label="Cereri HORECA">
      {#each sorted as item (item.id)}
        {@const step = nextStep[item.status]}
        {@const open = openId === item.id}
        <li class:open class:closed={item.status === 'CLOSED'}>
          <div class="hrow">
            <button class="main" type="button" aria-expanded={open} on:click={() => toggle(item)}>
              <span class="who">
                <strong>{item.businessName} · {item.contactName}</strong>
                <small>{formatDate(item.createdAt)}{item.city ? ` · ${item.city}` : ''} · {item.productsNeeded}</small>
              </span>
            </button>

            <a class="call" href={`tel:${item.phone.replace(/[^\d+]/g, '')}`} aria-label={`Sună ${item.contactName}`}>
              <i class="bi bi-telephone" aria-hidden="true"></i><span>{item.phone}</span>
            </a>

            <em class={`stat ${pillClass(item.status)}`}>{statusLabels[item.status] ?? item.status}</em>

            {#if step}
              <button class="act" type="button" disabled={busyId === item.id} on:click={() => update(item, step.status)}>
                <i class={`bi ${step.icon}`} aria-hidden="true"></i>
                {busyId === item.id ? 'Se salvează…' : step.label}
              </button>
            {:else}
              <span class="gap"></span>
            {/if}

            <button class="chev" type="button" aria-label={open ? 'Închide detaliile' : 'Deschide detaliile'} aria-expanded={open} on:click={() => toggle(item)}>
              <i class={`bi ${open ? 'bi-chevron-up' : 'bi-chevron-down'}`}></i>
            </button>
          </div>

          {#if open}
            <div class="panelIn">
              <dl class="facts">
                {#if item.businessType}<div><dt>Tip</dt><dd>{item.businessType}</dd></div>{/if}
                {#if item.address || item.city}<div><dt>Adresă</dt><dd>{[item.address, item.city].filter(Boolean).join(', ')}</dd></div>{/if}
                <div><dt>Produse</dt><dd>{item.productsNeeded}</dd></div>
                {#if item.estimatedQuantity}<div><dt>Cantitate</dt><dd>{item.estimatedQuantity}</dd></div>{/if}
                {#if item.frequency}<div><dt>Frecvență</dt><dd>{item.frequency}</dd></div>{/if}
                <div><dt>Contact</dt><dd>{item.preferredContact}</dd></div>
                {#if item.email}<div><dt>Email</dt><dd><a href={`mailto:${item.email}`}>{item.email}</a></dd></div>{/if}
                {#if item.message}<div><dt>Mesaj</dt><dd>{item.message}</dd></div>{/if}
              </dl>

              <label class="note">
                <span>Notă internă</span>
                <textarea rows="3" bind:value={noteDraft} disabled={busyId === item.id}></textarea>
              </label>

              <div class="bar">
                <button class="act" type="button" disabled={busyId === item.id || noteDraft === (item.adminNote ?? '')} on:click={() => update(item, item.status, noteDraft)}>
                  <i class="bi bi-save" aria-hidden="true"></i> Salvează nota
                </button>
                <span class="chips" role="group" aria-label="Schimbă starea">
                  {#each Object.entries(statusLabels) as [value, label]}
                    <button type="button" class:on={item.status === value} aria-pressed={item.status === value} disabled={busyId === item.id || item.status === value} on:click={() => update(item, value, noteDraft)}>{label}</button>
                  {/each}
                </span>
              </div>
            </div>
          {/if}
        </li>
      {/each}
    </ul>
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

  .toolbar {
    margin-bottom: 14px;
    display: grid;
    grid-template-columns: minmax(240px, 1fr) auto;
    gap: 10px;
    align-items: center;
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

  .list > li.closed .main {
    opacity: 0.55;
  }

  /* Not ".row": Bootstrap's global .row has negative margins. */
  .hrow {
    display: grid;
    grid-template-columns: minmax(0, 1fr) auto auto auto 44px;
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

  .stat {
    padding: 3px 10px;
    border-radius: var(--radius-sm);
    font-style: normal;
    font-size: 0.78rem;
    font-weight: 700;
    white-space: nowrap;
  }

  .stat.fresh { background: #dbeafe; color: #1e3a8a; }
  .stat.warn { background: #fff1c2; color: #7a5200; }
  .stat.neutral { background: #ece8dd; color: #5b5f52; }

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

  .act:disabled {
    opacity: 0.6;
    cursor: not-allowed;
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
    gap: 12px;
    padding: 10px 14px 14px;
    border-top: 1px dashed var(--line);
  }

  .facts {
    margin: 0;
    display: grid;
    gap: 0;
  }

  .facts > div {
    display: grid;
    grid-template-columns: 110px minmax(0, 1fr);
    gap: 10px;
    padding: 8px 0;
    border-bottom: 1px solid var(--line);
  }

  .facts dt {
    color: var(--muted);
    font-size: 0.82rem;
    font-weight: 700;
    text-transform: uppercase;
    letter-spacing: 0.06em;
  }

  .facts dd {
    margin: 0;
    overflow-wrap: anywhere;
  }

  .facts a {
    color: var(--accent);
    font-weight: 700;
  }

  .note {
    display: grid;
    gap: 6px;
  }

  .note span {
    color: var(--muted);
    font-size: 0.82rem;
    font-weight: 700;
    text-transform: uppercase;
    letter-spacing: 0.06em;
  }

  .note textarea {
    width: 100%;
    border: 1px solid var(--line);
    border-radius: var(--radius-sm);
    padding: 12px;
    background: #fff;
    color: var(--ink);
    font: inherit;
    font-size: max(16px, 1rem);
    resize: vertical;
  }

  .bar {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 10px;
  }

  .chips {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
  }

  .chips button {
    min-height: 44px;
    padding: 0 14px;
    border: 1px solid var(--line);
    border-radius: var(--radius-sm);
    background: var(--surface);
    color: var(--ink);
    font: inherit;
    font-weight: 700;
    cursor: pointer;
  }

  .chips button.on {
    background: var(--accent);
    border-color: var(--accent);
    color: #fffdf7;
  }

  .chips button:disabled {
    cursor: default;
  }

  /* Phone: who + chevron, then phone / status, then the main action. */
  @media (max-width: 760px) {
    .gap {
      display: none;
    }

    .hrow {
      grid-template-columns: minmax(0, 1fr) auto 44px;
      grid-template-areas:
        'main main chev'
        'call stat stat'
        'act act act';
      row-gap: 6px;
    }

    .main {
      grid-area: main;
    }

    .call {
      grid-area: call;
    }

    .stat {
      grid-area: stat;
      justify-self: end;
    }

    .act {
      grid-area: act;
    }

    .chev {
      grid-area: chev;
    }

    .toolbar {
      grid-template-columns: 1fr;
    }

    .facts > div {
      grid-template-columns: 1fr;
      gap: 2px;
    }

    .topbar .refresh {
      width: 100%;
    }
  }
</style>
