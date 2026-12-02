<script lang="ts">
  import { onMount } from 'svelte';
  import { invalidateAll } from '$app/navigation';
  import { DESAGA_HAMBAR_URL, formatSchedule, isValidDayHours, MAX_LEI, type SiteSettings } from '$lib/site-settings';
  import { formatMoney } from '$lib/format';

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

  // Plain-language state, so the owner (or Claude reading the page for her) can check it before saving.
  $: deliverySummary = form
    ? [
        'Acum pe site: clienții ridică comanda de la rulotă și plătesc în numerar.',
        form.hambarUrl && form.hambarVisible
          ? 'Butonul Hambar este vizibil în coș, în subsol și pe pagina de legume.'
          : 'Butonul Hambar este ascuns.',
        form.ownDelivery
          ? `Livrarea proprie este pregătită (${formatMoney(form.deliveryFee)}, gratuită de la ${formatMoney(form.freeDeliveryFrom)}, plata la șofer), dar nu apare încă la comandă.`
          : 'Livrarea proprie este oprită.',
      ].join(' ')
    : '';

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

      <section class="panel" aria-labelledby="delivery-title">
        <h2 id="delivery-title">Livrare</h2>
        <p class="preview-line" id="delivery-summary">{deliverySummary}</p>

        <fieldset aria-describedby="hambar-help">
          <legend>Livrare acasă prin Hambar (plata cu cardul pe Hambar)</legend>
          <p class="help" id="hambar-help">
            Clientul comandă și plătește pe hambar.ro, cu cardul; Hambar nu acceptă plata la livrare. Coletul pleacă prin
            Sameday, comanda minimă este 50 lei. Butonul nu apare niciodată pe prima pagină.
          </p>
          <div class="formGrid">
            <label class="full">
              <span>Pagina DeSaga pe Hambar</span>
              <input type="url" maxlength="300" placeholder={DESAGA_HAMBAR_URL} bind:value={form.hambarUrl} />
            </label>
            {#if form.hambarUrl !== DESAGA_HAMBAR_URL}
              <button type="button" class="link-btn full" on:click={() => form && (form.hambarUrl = DESAGA_HAMBAR_URL)}>
                Completează cu pagina DeSaga de pe Hambar
              </button>
            {/if}
            <label class="check full">
              <input type="checkbox" bind:checked={form.hambarVisible} />
              Arată clienților butonul „Livrare acasă prin Hambar” (coș, subsol, pagina de legume)
            </label>
          </div>
        </fieldset>

        <fieldset aria-describedby="own-help">
          <legend>Livrare proprie, plata în numerar la șofer</legend>
          <p class="help" id="own-help">
            În pregătire: se salvează, dar comanda de pe site rămâne doar cu ridicare de la rulotă până activăm livrarea.
          </p>
          <div class="formGrid">
            <label class="check full">
              <input type="checkbox" bind:checked={form.ownDelivery} />
              Pregătește livrarea proprie cu plata la șofer
            </label>
            <label>
              <span>Taxa de livrare (lei)</span>
              <input type="number" min="0" max={MAX_LEI} step="0.01" required bind:value={form.deliveryFee} />
            </label>
            <label>
              <span>Livrare gratuită de la (lei)</span>
              <input type="number" min="0" max={MAX_LEI} step="0.01" required bind:value={form.freeDeliveryFrom} />
            </label>
            <label class="full">
              <span>Zone și zile de livrare</span>
              <textarea rows="2" maxlength="300" placeholder="Ex.: Cluj-Napoca și Florești, marți și vineri 16–19" bind:value={form.deliveryAreas}></textarea>
            </label>
          </div>
        </fieldset>
      </section>

      <section class="panel">
        <h2>Linkuri și subsol</h2>
        <div class="formGrid">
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

  fieldset {
    margin: 0;
    padding: 12px 0 0;
    border: 0;
    border-top: 1px solid var(--line);
  }

  fieldset + fieldset {
    margin-top: 16px;
  }

  legend {
    float: left;
    width: 100%;
    margin: 0 0 4px;
    font-size: 1rem;
    font-weight: 700;
  }

  .help {
    clear: both;
    margin: 0 0 10px;
    color: var(--muted, inherit);
  }

  .link-btn {
    justify-self: start;
    min-height: 44px;
    padding: 0;
    border: 0;
    background: transparent;
    color: var(--accent);
    font-weight: 600;
    text-decoration: underline;
    text-underline-offset: 3px;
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
