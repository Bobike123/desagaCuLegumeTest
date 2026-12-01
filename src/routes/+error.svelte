<script lang="ts">
  import { page } from '$app/stores';

  $: missing = $page.status === 404;
</script>

<svelte:head>
  <title>{missing ? 'Pagina nu a fost găsită' : 'Eroare'} - DeSaga cu Legume</title>
  <meta name="robots" content="noindex" />
</svelte:head>

<div class="container py-5 text-center">
  <h1>{missing ? 'Pagina nu a fost găsită' : 'Ceva nu a mers'}</h1>
  <p>
    {missing
      ? 'Pagina sau produsul căutat nu există sau nu mai este afișat.'
      : 'Încearcă din nou în câteva momente.'}
  </p>
  <a href="/produse" class="btn btn-primary">Vezi produsele</a>
</div>
