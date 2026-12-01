<script lang="ts">
  import { onMount } from 'svelte';
  import { invalidateAll } from '$app/navigation';
  import { formatSchedule, isValidDayHours, type SiteSettings } from '$lib/site-settings';

  const dayNames = ['Luni', 'Marți', 'Miercuri', 'Joi', 'Vineri', 'Sâmbătă', 'Duminică'];

  type DayForm = { closed: boolean; open: string; close: string };

  let form: Omit<SiteSettings, 'hours' | 'orderRecipients'> | null = null;
  let days: DayForm[] = [];
  let recipients = '';
  let loading = true;
  let saving = false;
  let error = '';
  let success = '';

  $: hours = days.map((day) => (day.closed ? null : { open: day.open, close: day.close }));
  $: schedulePreview = hours.every(isValidDayHours)
    ? formatSchedule(hours)
    : 'Verifică orele: deschiderea trebuie să fie înaintea închiderii.';

  function fill(settings: SiteSettings) {
    const { hours: week, orderRecipients, ...rest } = settings;
    form = rest;
    days = week.map((day) => ({ closed: !day, open: day?.open ?? '10:00', close: day?.close ?? '17:30' }));
    recipients = orderRecipients.join('\n');
  }

  async function load() {
    loading = true;
    error = '';
    try {
      const res = await fetch('/api/admin/settings');
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data?.error);
      fill(data.settings);
    } catch (err) {
      error = (err as Error).message || 'Nu am putut încărca setările.';
    } finally {
      loading = false;
    }
  }

  async function save() {
    if (saving || !form) return;
    saving = true;
    error = '';
    success = '';
    try {
      const orderRecipients = recipients.split(/[\s,;]+/).filter(Boolean);
      const res = await fetch('/api/admin/settings', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...form, hours, orderRecipients }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data?.error);
      fill(data.settings);
      success = 'Setările au fost salvate. Pe site apar în cel mult un minut.';
      await invalidateAll();
    } catch (err) {
      error = (err as Error).message || 'Nu am putut salva setările.';
    } finally {
      saving = false;
    }
  }

  onMount(load);
</script>

<svelte:head>
  <title>Setări - Admin DeSaga</title>
</svelte:head>

<div class="admin-page">
  <header class="topbar">
    <h1>Setări</h1>
  </header>

  {#if error}
    <div class="notice danger" role="alert"><i class="bi bi-exclamation-triangle" aria-hidden="true"></i><span>{error}</span></div>
  {/if}
  {#if success}
    <div class="notice success" role="status"><i class="bi bi-check-circle" aria-hidden="true"></i><span>{success}</span></div>
  {/if}

  {#if loading}
    <section class="stateCard"><span class="spinner" aria-hidden="true"></span><strong>Se încarcă setările…</strong></section>
  {:else if form}
    <form on:submit|preventDefault={save}>
      <section class="panel">
        <h2>Program</h2>
        <p class="preview-line">{schedulePreview}</p>
        {#each days as day, index}
          <div class="day" role="group" aria-label={dayNames[index]}>
            <strong>{dayNames[index]}</strong>
            <label class="check"><input type="checkbox" bind:checked={day.closed} /> Închis</label>
            <input type="time" bind:value={day.open} disabled={day.closed} required aria-label={`${dayNames[index]}: deschidere`} />
            <input type="time" bind:value={day.close} disabled={day.closed} required aria-label={`${dayNames[index]}: închidere`} />
          </div>
        {/each}
      </section>

      <section class="panel">
        <h2>Anunț pe site</h2>
        <label>
          <span>Text anunț (închideri, sărbători)</span>
          <textarea rows="2" maxlength="240" bind:value={form.announcement}></textarea>
          <small>Apare sus pe toate paginile. Lasă gol ca să dispară.</small>
        </label>
      </section>

      <section class="panel">
        <h2>Contact</h2>
        <div class="formGrid">
          <label><span>Telefon</span><input type="tel" required maxlength="30" bind:value={form.phone} /></label>
          <label><span>Email de contact</span><input type="email" required maxlength="120" bind:value={form.contactEmail} /></label>
        </div>
      </section>

      <section class="panel">
        <h2>Comenzi și stoc</h2>
        <div class="formGrid">
          <label class="full">
            <span>Emailuri anunțate la fiecare comandă nouă</span>
            <textarea rows="3" required bind:value={recipients}></textarea>
            <small>Câte o adresă pe rând, cel mult 5.</small>
          </label>
          <label class="full">
            <span>Confirmare comandă în (ore)</span>
            <input type="number" min="1" max="168" step="1" required bind:value={form.orderResponseHours} />
            <small>Comenzile neconfirmate mai vechi sunt marcate „Întârziată”; cele confirmate, după 7 zile.</small>
          </label>
          <label class="check full">
            <input type="checkbox" bind:checked={form.showStockQuantity} />
            Arată clienților numărul exact din stoc (altfel doar „în stoc”)
          </label>
        </div>
      </section>

      <section class="panel">
        <h2>Linkuri și subsol</h2>
        <div class="formGrid">
          <label class="full">
            <span>Pagina DeSaga pe Hambar (livrare acasă)</span>
            <input type="url" maxlength="300" placeholder="https://" bind:value={form.hambarUrl} />
            <small>Butonul „Livrare acasă prin Hambar” apare doar dacă e completat.</small>
          </label>
          <label><span>Facebook</span><input type="url" maxlength="300" bind:value={form.facebookUrl} /></label>
          <label><span>Instagram</span><input type="url" maxlength="300" bind:value={form.instagramUrl} /></label>
          <label><span>Link partener (bara de sus)</span><input type="url" maxlength="300" bind:value={form.partnerUrl} /></label>
          <label><span>Nume partener</span><input maxlength="60" bind:value={form.partnerLabel} /></label>
          <label class="full">
            <span>Text în subsol</span>
            <textarea rows="2" maxlength="240" bind:value={form.footerTagline}></textarea>
          </label>
        </div>
      </section>

      <button class="save" type="submit" disabled={saving}>{saving ? 'Se salvează…' : 'Salvează setările'}</button>
    </form>
  {/if}
</div>

<style>
  form {
    max-width: 760px;
    display: grid;
    gap: 16px;
  }

  h2 {
    margin: 0 0 12px;
    font-size: 1.15rem;
    font-weight: 700;
  }

  .panel input,
  .panel textarea {
    font-size: max(16px, 1rem);
  }

  .preview-line {
    font-weight: 700;
    color: var(--accent);
  }

  .day {
    display: grid;
    grid-template-columns: 100px 100px minmax(0, 1fr) minmax(0, 1fr);
    gap: 8px;
    align-items: center;
    padding: 6px 0;
    border-top: 1px solid var(--line);
  }

  .day .check {
    margin: 0;
  }

  .check {
    min-height: 44px;
    display: flex;
    gap: 10px;
    align-items: center;
    font-weight: 600;
  }

  .check input {
    width: 20px;
    height: 20px;
    flex: none;
  }

  .save {
    min-height: 48px;
    border: 0;
    border-radius: var(--radius);
    background: var(--accent);
    color: #fffdf7;
    font-weight: 700;
  }

  .save:disabled {
    opacity: 0.6;
  }

  @media (max-width: 575.98px) {
    .day {
      grid-template-columns: 1fr 1fr;
    }
  }
</style>
