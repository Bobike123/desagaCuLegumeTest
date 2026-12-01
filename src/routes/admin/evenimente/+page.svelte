<script lang="ts">
  import { onMount } from 'svelte';
  import EventEditor from '$lib/components/admin/EventEditor.svelte';

  type EventItem = {
    id: string | number;
    title: string | null;
    description: string | null;
    date: string | null;
    location: string | null;
    event_type: string | null;
    image_url: string | null;
    published: boolean | null;
  };

  const TYPE_LABELS: Record<string, string> = { festival: 'Festival', piata: 'Piață', atelier: 'Atelier' };
  const dateFormat = new Intl.DateTimeFormat('ro-RO', { dateStyle: 'medium', timeStyle: 'short' });

  let items: EventItem[] = [];
  let loading = true;
  let error = '';
  let notice = '';
  let searchQuery = '';
  let openId = ''; // id of the expanded row, or 'new'
  let togglingId = '';

  const idOf = (item: EventItem) => String(item.id);

  function formatDate(value: string | null) {
    const d = value ? new Date(value) : null;
    return d && !Number.isNaN(d.getTime()) ? dateFormat.format(d) : 'Fără dată';
  }

  function isPast(item: EventItem) {
    const d = item.date ? new Date(item.date) : null;
    return Boolean(d && !Number.isNaN(d.getTime()) && d.getTime() < Date.now());
  }

  function flash(message: string) {
    notice = message;
    setTimeout(() => (notice = ''), 2800);
  }

  async function loadItems() {
    loading = true;
    error = '';
    try {
      const res = await fetch('/api/evenimente?admin=true&limit=100');
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data?.error ?? 'Eroare la încărcarea evenimentelor');
      items = Array.isArray(data?.items) ? (data.items as EventItem[]) : [];
    } catch (err) {
      error = err instanceof Error ? err.message : 'Eroare la încărcare';
    } finally {
      loading = false;
    }
  }

  // One tap on the status badge publishes / unpublishes without opening the row.
  async function togglePublished(item: EventItem) {
    if (togglingId) return;
    togglingId = idOf(item);
    error = '';
    try {
      const res = await fetch('/api/evenimente', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ids: [idOf(item)], published: !item.published }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data?.error ?? 'Nu s-a putut actualiza evenimentul.');
      items = items.map((row) => (idOf(row) === idOf(item) ? { ...row, published: !item.published } : row));
      flash(item.published ? 'Eveniment trecut în draft.' : 'Eveniment publicat.');
    } catch (err) {
      error = err instanceof Error ? err.message : 'Nu s-a putut actualiza evenimentul.';
    } finally {
      togglingId = '';
    }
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
    return !q || `${item.title ?? ''} ${item.location ?? ''} ${item.event_type ?? ''}`.toLowerCase().includes(q);
  });
</script>

<svelte:head>
  <title>Evenimente - Admin DeSaga</title>
</svelte:head>

<div class="admin-page">
  <header class="topbar">
    <h1>Evenimente</h1>
    <button class="add" type="button" on:click={() => toggle('new')}>
      <i class="bi bi-plus-lg"></i> Eveniment nou
    </button>
  </header>

  {#if notice}
    <div class="notice success" role="status"><i class="bi bi-check-circle"></i>{notice}</div>
  {/if}
  {#if error}
    <div class="notice danger" role="alert"><i class="bi bi-exclamation-triangle"></i>{error}</div>
  {/if}

  <section class="toolbar">
    <label class="searchBox" aria-label="Caută evenimente">
      <i class="bi bi-search" aria-hidden="true"></i>
      <input type="search" placeholder="Caută eveniment sau locație" bind:value={searchQuery} />
    </label>
    <span class="count">{loading ? '…' : filtered.length} evenimente</span>
  </section>

  {#if openId === 'new'}
    <section class="sheet" aria-label="Eveniment nou">
      <h2>Eveniment nou</h2>
      <EventEditor on:saved={() => done('Evenimentul a fost adăugat.')} on:close={() => (openId = '')} />
    </section>
  {/if}

  {#if loading}
    <section class="stateCard"><span class="spinner" aria-hidden="true"></span><strong>Se încarcă evenimentele…</strong></section>
  {:else if filtered.length === 0}
    <section class="emptyCard">
      <i class="bi bi-calendar-event"></i>
      <h2>Niciun eveniment</h2>
      <p>Schimbă căutarea sau adaugă un eveniment nou.</p>
    </section>
  {:else}
    <ul class="list" aria-label="Lista evenimentelor">
      {#each filtered as item (idOf(item))}
        <li class:open={openId === idOf(item)} class:past={isPast(item)}>
          <div class="head">
            <button class="erow" type="button" aria-expanded={openId === idOf(item)} on:click={() => toggle(idOf(item))}>
              <span class="name">
                <strong>{item.title ?? 'Fără titlu'}</strong>
                <small>
                  {formatDate(item.date)} · {item.location ?? 'Fără locație'} · {TYPE_LABELS[String(item.event_type ?? '').toLowerCase()] ?? 'Eveniment'}{isPast(item) ? ' · trecut' : ''}
                </small>
              </span>
              <i class={`bi ${openId === idOf(item) ? 'bi-chevron-up' : 'bi-chevron-down'}`} aria-hidden="true"></i>
            </button>
            <button
              class="pub"
              class:good={item.published}
              type="button"
              disabled={togglingId === idOf(item)}
              aria-label={item.published ? 'Publicat, apasă ca să treci în draft' : 'Draft, apasă ca să publici'}
              on:click={() => togglePublished(item)}
            >
              {item.published ? 'Publicat' : 'Draft'}
            </button>
          </div>
          {#if openId === idOf(item)}
            <div class="panelIn">
              <EventEditor
                {item}
                on:saved={() => done('Evenimentul a fost salvat.')}
                on:deleted={() => done('Evenimentul a fost șters.')}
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

  .list li.past .name {
    opacity: 0.6;
  }

  .head {
    display: flex;
    align-items: center;
    gap: 8px;
    padding-right: 12px;
  }

  .erow {
    flex: 1;
    min-width: 0;
    min-height: 60px;
    padding: 8px 14px;
    display: grid;
    grid-template-columns: minmax(0, 1fr) 20px;
    align-items: center;
    gap: 12px;
    border: 0;
    background: transparent;
    color: var(--ink);
    font: inherit;
    text-align: left;
    cursor: pointer;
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
  }

  .pub {
    min-height: 44px;
    padding: 0 14px;
    border: 0;
    border-radius: var(--radius-sm);
    background: #ece8dd;
    color: #5b5f52;
    font: inherit;
    font-size: 0.85rem;
    font-weight: 700;
    white-space: nowrap;
    cursor: pointer;
  }

  .pub.good {
    background: #e7f7dd;
    color: #25631c;
  }

  .pub:disabled {
    opacity: 0.6;
    cursor: progress;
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
