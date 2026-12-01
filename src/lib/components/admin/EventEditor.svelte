<script lang="ts">
  import { createEventDispatcher } from 'svelte';
  import { fallbackImage } from '$lib/images';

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

  // Inline editor shown inside a list row. item = null creates a new event.
  export let item: EventItem | null = null;

  const dispatch = createEventDispatcher<{ saved: void; deleted: void; close: void }>();

  const types = [
    { value: 'festival', label: 'Festival' },
    { value: 'piata', label: 'Piață' },
    { value: 'atelier', label: 'Atelier' },
  ];

  function toDatetimeLocal(value: string | null) {
    const d = value ? new Date(value) : null;
    if (!d || Number.isNaN(d.getTime())) return '';
    const pad = (n: number) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
  }

  let form = {
    title: item?.title ?? '',
    description: item?.description ?? '',
    date: toDatetimeLocal(item?.date ?? null),
    location: item?.location ?? '',
    event_type: String(item?.event_type ?? 'festival').toLowerCase(),
    image_url: item?.image_url ?? '',
    published: Boolean(item?.published),
  };
  let imageFile: File | null = null;
  let preview = form.image_url;
  let busy = false;
  let error = '';

  function pickImage(event: Event) {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) return;
    imageFile = file;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') preview = reader.result;
    };
    reader.readAsDataURL(file);
  }

  function dropImage() {
    imageFile = null;
    preview = '';
    form.image_url = '';
  }

  async function save() {
    if (busy) return;
    busy = true;
    error = '';
    try {
      let imageUrl = form.image_url;
      if (imageFile) {
        const body = new FormData();
        body.append('file', imageFile);
        body.append('folder', 'events');
        const upload = await fetch('/api/products/upload', { method: 'POST', body });
        const uploaded = await upload.json().catch(() => ({}));
        if (!upload.ok) throw new Error(uploaded?.error ?? 'Încărcarea pozei a eșuat.');
        imageUrl = uploaded.url ?? imageUrl;
      }

      const res = await fetch(item ? `/api/evenimente/${item.id}` : '/api/evenimente', {
        method: item ? 'PATCH' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: form.title,
          description: form.description,
          date: form.date ? new Date(form.date).toISOString() : '',
          location: form.location,
          event_type: form.event_type,
          image_url: imageUrl || null,
          published: form.published,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data?.error ?? 'Nu s-a putut salva evenimentul.');
      dispatch('saved');
    } catch (err) {
      error = err instanceof Error ? err.message : 'Nu s-a putut salva evenimentul.';
    } finally {
      busy = false;
    }
  }

  async function remove() {
    if (busy || !item) return;
    if (!confirm(`Ștergi evenimentul „${form.title}”?`)) return;
    busy = true;
    error = '';
    try {
      const res = await fetch(`/api/evenimente/${item.id}`, { method: 'DELETE' });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data?.error ?? 'Nu s-a putut șterge evenimentul.');
      dispatch('deleted');
    } catch (err) {
      error = err instanceof Error ? err.message : 'Nu s-a putut șterge evenimentul.';
    } finally {
      busy = false;
    }
  }
</script>

<form class="editor" on:submit|preventDefault={save}>
  {#if error}
    <div class="notice danger" role="alert"><i class="bi bi-exclamation-triangle"></i>{error}</div>
  {/if}

  <label class="field">
    <span>Titlu</span>
    <input bind:value={form.title} required autocomplete="off" disabled={busy} />
  </label>

  <div class="pair">
    <label class="field">
      <span>Data și ora</span>
      <input type="datetime-local" bind:value={form.date} required disabled={busy} />
    </label>
    <label class="field">
      <span>Locație</span>
      <input bind:value={form.location} required autocomplete="off" disabled={busy} />
    </label>
  </div>

  <div class="field">
    <span>Tip</span>
    <div class="chips" role="radiogroup" aria-label="Tip eveniment">
      {#each types as option}
        <button type="button" role="radio" aria-checked={form.event_type === option.value} class:on={form.event_type === option.value} disabled={busy} on:click={() => (form.event_type = option.value)}>{option.label}</button>
      {/each}
    </div>
  </div>

  <label class="field">
    <span>Descriere</span>
    <textarea rows="4" bind:value={form.description} required disabled={busy}></textarea>
  </label>

  <div class="field">
    <span>Poză</span>
    {#if preview}
      <img class="thumb" src={preview} alt="Poza evenimentului" on:error={fallbackImage} />
    {/if}
    <div class="chips">
      <label class="file"><i class="bi bi-camera"></i> {preview ? 'Schimbă poza' : 'Adaugă poză'}<input type="file" accept="image/jpeg,image/png,image/webp" on:change={pickImage} disabled={busy} /></label>
      {#if preview}
        <button type="button" class="danger" disabled={busy} on:click={dropImage}>Elimină poza</button>
      {/if}
    </div>
  </div>

  <div class="field">
    <span>Pe site</span>
    <div class="chips" role="radiogroup" aria-label="Vizibilitate">
      <button type="button" role="radio" aria-checked={form.published} class:on={form.published} disabled={busy} on:click={() => (form.published = true)}>Publicat</button>
      <button type="button" role="radio" aria-checked={!form.published} class:on={!form.published} disabled={busy} on:click={() => (form.published = false)}>Draft</button>
    </div>
  </div>

  <div class="bar">
    <button class="save" type="submit" disabled={busy}>{busy ? 'Se salvează…' : item ? 'Salvează' : 'Adaugă evenimentul'}</button>
    <button type="button" disabled={busy} on:click={() => dispatch('close')}>Închide</button>
    {#if item}
      <button type="button" class="danger" disabled={busy} on:click={remove}>Șterge</button>
    {/if}
  </div>
</form>

<style>
  .editor {
    display: grid;
    gap: 14px;
    padding: 4px 0 6px;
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

  .thumb {
    width: min(100%, 260px);
    aspect-ratio: 16 / 9;
    object-fit: cover;
    border: 1px solid var(--line);
    border-radius: var(--radius-sm);
    background: #f3eee2;
  }

  .file {
    position: relative;
    min-height: 48px;
    padding: 0 16px;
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

  @media (max-width: 640px) {
    .pair {
      grid-template-columns: 1fr;
    }
  }
</style>
