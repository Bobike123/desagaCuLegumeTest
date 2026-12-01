<script lang="ts">
  import MessageThread from '$lib/components/MessageThread.svelte';
</script>

<svelte:head>
  <title>Mesaje - Admin DeSaga</title>
</svelte:head>

<div class="admin-page">
  <header class="topbar">
    <h1>Mesaje</h1>
  </header>

  <section class="threadShell">
    <MessageThread mode="admin" expanded={true} collapsible={false} title="Mesagerie suport" subtitle="Caută, filtrează, răspunde și schimbă starea conversațiilor." />
  </section>
</div>

<style>
  .threadShell {
    border: 1px solid var(--line);
    border-radius: var(--radius-lg);
    padding: clamp(10px, 2vw, 18px);
    background: var(--surface);
    overflow: hidden;
  }

  :global(.threadShell *) {
    min-width: 0;
  }

  :global(.threadShell input),
  :global(.threadShell textarea),
  :global(.threadShell select),
  :global(.threadShell button) {
    min-height: 44px;
  }

  :global(.threadShell table) {
    width: 100%;
  }

  @media (max-width: 640px) {
    .threadShell {
      padding: 8px;
    }
  }
</style>
