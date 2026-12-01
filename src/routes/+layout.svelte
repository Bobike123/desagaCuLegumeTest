<script lang="ts">
  import { onMount } from 'svelte';
  import { page } from '$app/stores';
  import Navigation from '$lib/components/Navigation.svelte';
  import MobileTabBar from '$lib/components/MobileTabBar.svelte';
  import Footer from '$lib/components/Footer.svelte';
  import ScrollToTop from '$lib/components/ScrollToTop.svelte';
  import CookieConsentBanner from '$lib/components/CookieConsentBanner.svelte';
  import { auth } from '$lib/stores/auth';
  import { cart } from '$lib/stores/cart';
  import { siteSettings } from '$lib/stores/site-settings';
  import 'bootstrap/dist/css/bootstrap.min.css';
  import 'bootstrap-icons/font/bootstrap-icons.css';
  import '$lib/styles/global.css';

  onMount(() => {
    // Bootstrap's JS bundle is intentionally NOT loaded: the only consumer was
    // the mobile nav drawer, which is now a self-contained Svelte + CSS drawer
    // (see Navigation.svelte). Everything else uses Bootstrap CSS only.
    cart.hydrate();
    void auth.initAuth();
  });

  $: isAdminRoute = $page.url.pathname.startsWith('/admin');
</script>

{#if !isAdminRoute}
  {#if $siteSettings.announcement}
    <aside class="announcement" aria-label="Anunț">
      <div class="container">
        <i class="bi bi-megaphone" aria-hidden="true"></i>
        <span>{$siteSettings.announcement}</span>
      </div>
    </aside>
  {/if}
  <Navigation />
{/if}

<main class="app-main">
  <slot />
  <ScrollToTop />
  <CookieConsentBanner />
</main>

{#if !isAdminRoute}
  <Footer />
  <MobileTabBar />
{/if}

<style>
  /* dvh, not vh: mobile browser chrome makes 100vh taller than the visible
     area, which pushed the footer below the fold on every phone. */
  .announcement {
    padding-block: var(--space-2);
    background: var(--clay-wash);
    border-bottom: 1px solid var(--line-strong);
    color: var(--ink);
    font-weight: 600;
  }

  .announcement .container {
    display: flex;
    gap: var(--space-2);
    justify-content: center;
  }

  .announcement i {
    color: var(--clay);
  }

  main.app-main {
    min-height: calc(100dvh - 200px);
    background: var(--paper);
  }
</style>
