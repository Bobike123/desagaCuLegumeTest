<script lang="ts">
  import { page } from '$app/stores';
  import { absoluteUrl, STORE_INFO } from '$lib/seo/site';

  export let title: string;
  export let description: string;
  export let image = '/images/shared/logo.png';

  // url is missing when a component is rendered outside SvelteKit (browser tests).
  $: url = absoluteUrl($page.url?.pathname);
  $: imageUrl = /^https?:\/\//i.test(image) ? image : absoluteUrl(image);
  // Search engines cut long snippets; keep whole words.
  $: summary =
    description.length > 160 ? `${description.slice(0, 157).replace(/\s+\S*$/, '')}…` : description;
</script>

<svelte:head>
  <title>{title}</title>
  <meta name="description" content={summary} />
  <link rel="canonical" href={url} />
  <meta property="og:type" content="website" />
  <meta property="og:locale" content="ro_RO" />
  <meta property="og:site_name" content={STORE_INFO.name} />
  <meta property="og:title" content={title} />
  <meta property="og:description" content={summary} />
  <meta property="og:url" content={url} />
  <meta property="og:image" content={imageUrl} />
  <meta name="twitter:card" content="summary_large_image" />
</svelte:head>
