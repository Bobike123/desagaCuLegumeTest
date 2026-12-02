<script lang="ts">
  import { siteSettings } from '$lib/stores/site-settings';

  export let onDark = false;
</script>

{#if $siteSettings.hambarUrl && $siteSettings.hambarVisible}
  <a class="hambar" class:on-dark={onDark} href={$siteSettings.hambarUrl} target="_blank" rel="noopener noreferrer">
    <i class="bi bi-truck" aria-hidden="true"></i>
    <span>Livrare acasă prin Hambar</span>
  </a>
{/if}

<style>
  .hambar {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: var(--space-2);
    min-height: 44px;
    padding: 0.55rem 1rem;
    border: 1px solid var(--line-strong);
    border-radius: var(--radius);
    color: var(--ink);
    font-weight: 700;
    text-decoration: none;
  }

  .hambar:hover {
    border-color: var(--tomato-ink);
    color: var(--tomato-ink);
  }

  .hambar:focus-visible {
    outline: 2px solid var(--tomato-ink);
    outline-offset: 2px;
  }

  .hambar.on-dark {
    margin-top: var(--space-2);
    border-color: rgba(255, 255, 255, 0.4);
    color: #fff;
  }

  .hambar.on-dark:focus-visible {
    outline-color: #fff;
  }
</style>
