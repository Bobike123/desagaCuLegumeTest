<script lang="ts">
  import { createEventDispatcher, onMount } from 'svelte';
  import { fallbackImage, PLACEHOLDER_IMAGE } from '$lib/images';
  import { PRODUCT_CATEGORIES, DEFAULT_CATEGORY_SLUG } from '$lib/categories';

  // Inline editor shown inside a list row. id = null creates a new product.
  export let id: string | null = null;

  const dispatch = createEventDispatcher<{ saved: void; deleted: void; close: void }>();

  type Media = { key: string; url: string; file: File | null; preview: string };
  type ProductImage = { url?: string | null; image_url?: string | null } | string;

  const statuses = [
    { value: 'ACTIVE', label: 'Activ' },
    { value: 'OUT_OF_STOCK', label: 'Epuizat' },
    { value: 'DISCONTINUED', label: 'Scos din ofertă' },
    { value: 'DRAFT', label: 'Draft' },
  ];
  const units = [
    { value: 'PER_KG', label: 'per kg' },
    { value: 'PER_BUC', label: 'pe buc.' },
  ];
  const labels = [
    { value: 'NONE', label: 'Fără' },
    { value: 'NOU', label: 'NOU' },
    { value: 'PROMOTIE', label: 'Reducere' },
    { value: 'NOU_PROMOTIE', label: 'NOU + Reducere' },
  ];

  let form = {
    sku: '',
    name: '',
    category: DEFAULT_CATEGORY_SLUG,
    description: '',
    price: 0,
    measure_unit: 'PER_KG',
    promotion_label: 'NONE',
    stock_quantity: 0,
    status: 'ACTIVE',
    sort_order: null as number | null,
  };
  let media: Media[] = [];
  let urlDraft = '';
  let loading = id !== null;
  let busy = false;
  let error = '';

  $: stockWarning = form.status === 'ACTIVE' && Number(form.stock_quantity) <= 0;

  const mediaKey = () => `m-${Date.now()}-${Math.random().toString(16).slice(2)}`;
  const imageUrlOf = (image: ProductImage) =>
    (typeof image === 'string' ? image : String(image?.url ?? image?.image_url ?? '')).trim();

  onMount(async () => {
    if (id === null) return;
    try {
      const res = await fetch(`/api/products/${id}`);
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data?.error ?? 'Nu am putut încărca produsul.');
      const item = data.item ?? {};
      form = {
        sku: item.sku ?? '',
        name: item.name ?? '',
        category: item.category ?? DEFAULT_CATEGORY_SLUG,
        description: item.description ?? '',
        price: Number(item.price ?? 0),
        measure_unit: item.measure_unit ?? 'PER_KG',
        promotion_label: item.promotion_label ?? 'NONE',
        stock_quantity: Number(item.stock_quantity ?? 0),
        status: item.status ?? 'ACTIVE',
        sort_order: item.sort_order ?? null,
      };
      const urls = new Set<string>();
      if (item.image_url) urls.add(String(item.image_url).trim());
      for (const image of Array.isArray(item.images) ? item.images : []) {
        const url = imageUrlOf(image);
        if (url) urls.add(url);
      }
      media = [...urls].map((url) => ({ key: mediaKey(), url, file: null, preview: url }));
    } catch (err) {
      error = err instanceof Error ? err.message : 'Nu am putut încărca produsul.';
    } finally {
      loading = false;
    }
  });

  function addUrl() {
    const url = urlDraft.trim();
    urlDraft = '';
    if (url && !media.some((item) => item.url === url)) {
      media = [...media, { key: mediaKey(), url, file: null, preview: url }];
    }
  }

  function addFiles(event: Event) {
    const input = event.target as HTMLInputElement;
    for (const file of Array.from(input.files ?? [])) {
      const key = mediaKey();
      media = [...media, { key, url: '', file, preview: '' }];
      const reader = new FileReader();
      reader.onload = () => {
        const preview = typeof reader.result === 'string' ? reader.result : '';
        media = media.map((item) => (item.key === key ? { ...item, preview } : item));
      };
      reader.readAsDataURL(file);
    }
    input.value = '';
  }

  const makeMain = (index: number) => (media = [media[index], ...media.filter((_, i) => i !== index)]);
  const removeMedia = (index: number) => (media = media.filter((_, i) => i !== index));

  async function uploadImage(file: File) {
    const body = new FormData();
    body.append('file', file);
    const res = await fetch('/api/products/upload', { method: 'POST', body });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data?.error ?? 'Încărcarea imaginii a eșuat.');
    return data.url as string;
  }

  async function save() {
    if (busy) return;
    busy = true;
    error = '';
    try {
      const urls: string[] = [];
      for (const item of media) {
        const url = item.file ? await uploadImage(item.file) : item.url.trim();
        if (url && !urls.includes(url)) urls.push(url);
      }
      const res = await fetch(id === null ? '/api/products' : `/api/products/${id}`, {
        method: id === null ? 'POST' : 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...form, image_url: urls[0] ?? '', images: urls }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data?.error ?? 'Nu s-a putut salva produsul.');
      dispatch('saved');
    } catch (err) {
      error = err instanceof Error ? err.message : 'Nu s-a putut salva produsul.';
    } finally {
      busy = false;
    }
  }

  async function remove() {
    if (busy || id === null) return;
    if (!confirm(`Ștergi definitiv „${form.name}”?`)) return;
    busy = true;
    error = '';
    try {
      const res = await fetch(`/api/products/${id}`, { method: 'DELETE' });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data?.error ?? 'Nu s-a putut șterge produsul.');
      dispatch('deleted');
    } catch (err) {
      error = err instanceof Error ? err.message : 'Nu s-a putut șterge produsul.';
    } finally {
      busy = false;
    }
  }
</script>

{#if loading}
  <p class="hint"><span class="spinner" aria-hidden="true"></span> Se încarcă…</p>
{:else}
  <form class="editor" on:submit|preventDefault={save}>
    {#if error}
      <div class="notice danger" role="alert"><i class="bi bi-exclamation-triangle"></i>{error}</div>
    {/if}

    <label class="field wide">
      <span>Nume</span>
      <input bind:value={form.name} required autocomplete="off" disabled={busy} />
    </label>

    <div class="pair">
      <label class="field">
        <span>Preț (lei)</span>
        <input type="number" inputmode="decimal" step="0.01" min="0" bind:value={form.price} required disabled={busy} />
      </label>
      <label class="field">
        <span>Stoc</span>
        <input type="number" inputmode="numeric" min="0" bind:value={form.stock_quantity} required disabled={busy} />
      </label>
    </div>

    <div class="field">
      <span>Stare</span>
      <div class="chips" role="radiogroup" aria-label="Stare">
        {#each statuses as option}
          <button type="button" role="radio" aria-checked={form.status === option.value} class:on={form.status === option.value} disabled={busy} on:click={() => (form.status = option.value)}>{option.label}</button>
        {/each}
      </div>
      {#if stockWarning}<small class="warn">Activ cu stoc 0 apare ca indisponibil.</small>{/if}
    </div>

    <div class="field">
      <span>Se vinde</span>
      <div class="chips" role="radiogroup" aria-label="Unitate">
        {#each units as option}
          <button type="button" role="radio" aria-checked={form.measure_unit === option.value} class:on={form.measure_unit === option.value} disabled={busy} on:click={() => (form.measure_unit = option.value)}>{option.label}</button>
        {/each}
      </div>
    </div>

    <div class="field">
      <span>Etichetă</span>
      <div class="chips" role="radiogroup" aria-label="Etichetă">
        {#each labels as option}
          <button type="button" role="radio" aria-checked={form.promotion_label === option.value} class:on={form.promotion_label === option.value} disabled={busy} on:click={() => (form.promotion_label = option.value)}>{option.label}</button>
        {/each}
      </div>
    </div>

    <label class="field wide">
      <span>Categorie</span>
      <select bind:value={form.category} disabled={busy}>
        {#each PRODUCT_CATEGORIES as category}
          <option value={category.slug}>{category.name}</option>
        {/each}
      </select>
    </label>

    <label class="field wide">
      <span>Ordine în magazin</span>
      <input type="number" inputmode="numeric" min="0" max="10000" step="1" bind:value={form.sort_order} disabled={busy} />
      <small>Numărul mai mic apare primul (1, 2, 3…). Gol = după cele numerotate.</small>
    </label>

    <label class="field wide">
      <span>Descriere</span>
      <textarea rows="4" bind:value={form.description} disabled={busy}></textarea>
    </label>

    <div class="field wide">
      <span>Poze {media.length ? `(${media.length})` : ''}</span>
      {#if media.length}
        <ul class="thumbs">
          {#each media as item, index (item.key)}
            <li>
              <img src={item.preview || item.url || PLACEHOLDER_IMAGE} alt={`Poza ${index + 1}`} on:error={fallbackImage} />
              {#if index === 0}
                <em>Principală</em>
              {:else}
                <button type="button" disabled={busy} on:click={() => makeMain(index)}>Fă principală</button>
              {/if}
              <button type="button" class="danger" disabled={busy} aria-label={`Elimină poza ${index + 1}`} on:click={() => removeMedia(index)}>Elimină</button>
            </li>
          {/each}
        </ul>
      {/if}
      <label class="file"><i class="bi bi-camera"></i> Adaugă poze<input type="file" accept="image/jpeg,image/png,image/webp" multiple on:change={addFiles} disabled={busy} /></label>
      <div class="urlRow">
        <input bind:value={urlDraft} placeholder="sau lipește un link https://…" disabled={busy} on:keydown={(e) => e.key === 'Enter' && (e.preventDefault(), addUrl())} />
        <button type="button" disabled={busy || !urlDraft.trim()} on:click={addUrl}>Adaugă</button>
      </div>
    </div>

    <label class="field wide">
      <span>SKU (opțional)</span>
      <input bind:value={form.sku} autocomplete="off" disabled={busy} />
    </label>

    <div class="bar">
      <button class="save" type="submit" disabled={busy}>{busy ? 'Se salvează…' : id === null ? 'Adaugă produsul' : 'Salvează'}</button>
      <button type="button" disabled={busy} on:click={() => dispatch('close')}>Închide</button>
      {#if id !== null}
        <button type="button" class="danger" disabled={busy} on:click={remove}>Șterge</button>
      {/if}
    </div>
  </form>
{/if}

<style>
  .editor {
    display: grid;
    gap: 14px;
    padding: 4px 0 6px;
  }

  .hint {
    margin: 0;
    padding: 12px 0;
    color: var(--muted);
  }

  .field {
    display: grid;
    gap: 6px;
    min-width: 0;
  }

  .field > span {
    font-size: 0.82rem;
    font-weight: 700;
    text-transform: uppercase;
    letter-spacing: 0.06em;
    color: var(--muted);
  }

  .pair {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 12px;
  }

  input:not([type='file']),
  select,
  textarea {
    width: 100%;
    min-height: 48px;
    border: 1px solid var(--line);
    border-radius: var(--radius-sm);
    padding: 0 12px;
    background: #fff;
    color: var(--ink);
    font: inherit;
    font-size: max(16px, 1rem); /* below 16px iOS zooms the page on focus */
    font-weight: 600;
  }

  textarea {
    padding: 12px;
    resize: vertical;
  }

  .chips {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
  }

  button {
    min-height: 44px;
    padding: 0 16px;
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

  button:disabled {
    opacity: 0.6;
    cursor: not-allowed;
  }

  .danger {
    color: #842029;
  }

  .warn {
    color: #7a5200;
  }

  .thumbs {
    list-style: none;
    margin: 0;
    padding: 0;
    display: flex;
    flex-wrap: wrap;
    gap: 10px;
  }

  .thumbs li {
    display: grid;
    gap: 4px;
    width: 112px;
  }

  .thumbs img {
    width: 112px;
    aspect-ratio: 4 / 3;
    object-fit: cover;
    border: 1px solid var(--line);
    border-radius: var(--radius-sm);
    background: #f3eee2;
  }

  .thumbs em {
    min-height: 44px;
    display: grid;
    place-items: center;
    font-style: normal;
    font-size: 0.85rem;
    font-weight: 700;
    color: var(--accent);
  }

  .thumbs button {
    padding: 0 6px;
    font-size: 0.85rem;
  }

  .file {
    position: relative;
    min-height: 48px;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 8px;
    border: 1px dashed var(--line);
    border-radius: var(--radius-sm);
    font-weight: 700;
    cursor: pointer;
  }

  .file input {
    position: absolute;
    width: 1px;
    height: 1px;
    opacity: 0;
  }

  .file:focus-within {
    outline: 2px solid var(--accent);
    outline-offset: 2px;
  }

  .urlRow {
    display: grid;
    grid-template-columns: 1fr auto;
    gap: 8px;
  }

  .bar {
    display: flex;
    flex-wrap: wrap;
    gap: 10px;
    padding-top: 6px;
    border-top: 1px solid var(--line);
  }

  .save {
    flex: 1 1 160px;
    min-height: 48px;
    border: 0;
    background: var(--accent);
    color: #fffdf7;
  }
</style>
