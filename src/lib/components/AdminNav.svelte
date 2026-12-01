<script lang="ts">
  import { goto } from '$app/navigation';
  import { page } from '$app/stores';
  import { auth } from '$lib/stores/auth';

  // Ordered by how often they are used; orders is the daily task.
  const links = [
    { href: '/admin/comenzi', label: 'Comenzi', icon: 'bi-receipt' },
    { href: '/admin/produse', label: 'Produse', icon: 'bi-box-seam' },
    { href: '/admin/messages', label: 'Mesaje', icon: 'bi-chat-dots' },
    { href: '/admin/evenimente', label: 'Evenimente', icon: 'bi-calendar-event' },
    { href: '/admin/horeca', label: 'HORECA', icon: 'bi-shop' },
    { href: '/admin/security', label: 'Securitate', icon: 'bi-shield-exclamation' },
    { href: '/admin/setari', label: 'Setări', icon: 'bi-gear' },
  ];

  $: currentPath = $page.url.pathname.replace(/\/+$/, '') || '/';
  const isActive = (href: string, path: string) => path === href || path.startsWith(`${href}/`);

  async function handleLogout() {
    await auth.logout();
    await goto('/cont');
  }
</script>

<!-- Desktop: sidebar -->
<nav class="side" aria-label="Administrare">
  <a class="brand" href="/admin/comenzi"><strong>Administrare</strong><small>DeSaga cu Legume</small></a>

  <ul>
    {#each links as item (item.href)}
      <li>
        <a href={item.href} class:active={isActive(item.href, currentPath)} aria-current={isActive(item.href, currentPath) ? 'page' : undefined}>
          <i class={`bi ${item.icon}`} aria-hidden="true"></i>
          <span>{item.label}</span>
        </a>
      </li>
    {/each}
  </ul>

  <div class="bottom">
    <a href="/" target="_blank" rel="noopener noreferrer"><i class="bi bi-box-arrow-up-right" aria-hidden="true"></i><span>Vezi site-ul</span></a>
    <button type="button" on:click={handleLogout}><i class="bi bi-box-arrow-right" aria-hidden="true"></i><span>Deconectare</span></button>
  </div>
</nav>

<!-- Phone: slim top bar + bottom tabs, so every section is one tap away -->
<header class="top">
  <strong>Admin DeSaga</strong>
  <span>
    <a href="/" target="_blank" rel="noopener noreferrer" aria-label="Vezi site-ul"><i class="bi bi-box-arrow-up-right"></i></a>
    <button type="button" aria-label="Deconectare" on:click={handleLogout}><i class="bi bi-box-arrow-right"></i></button>
  </span>
</header>

<nav class="tabs" aria-label="Administrare">
  {#each links as item (item.href)}
    <a href={item.href} class:active={isActive(item.href, currentPath)} aria-current={isActive(item.href, currentPath) ? 'page' : undefined}>
      <i class={`bi ${item.icon}`} aria-hidden="true"></i>
      <span>{item.label}</span>
    </a>
  {/each}
</nav>

<style>
  .side,
  .top,
  .tabs {
    --nav-surface: #fffdf7;
    --nav-ink: #1d241b;
    --nav-muted: #6b7165;
    --nav-line: rgba(31, 42, 28, 0.12);
    --nav-accent: #274f2a;
    background: var(--nav-surface);
    color: var(--nav-ink);
  }

  a,
  button {
    color: inherit;
    text-decoration: none;
    font: inherit;
    cursor: pointer;
  }

  /* ---------- Desktop sidebar ---------- */
  .side {
    position: fixed;
    inset: 0 auto 0 0;
    z-index: 1040;
    width: 240px;
    padding: 16px;
    display: flex;
    flex-direction: column;
    border-right: 1px solid var(--nav-line);
  }

  .brand {
    display: grid;
    margin-bottom: 20px;
  }

  .brand small {
    color: var(--nav-muted);
  }

  .side ul {
    list-style: none;
    margin: 0;
    padding: 0;
    display: grid;
    gap: 4px;
  }

  .side a,
  .side button {
    min-height: 44px;
    padding: 0 12px;
    display: flex;
    align-items: center;
    gap: 12px;
    border: 0;
    border-radius: 5px;
    background: transparent;
    font-weight: 600;
    text-align: left;
    width: 100%;
  }

  .side ul a.active {
    background: var(--nav-accent);
    color: #fffdf7;
  }

  .bottom {
    margin-top: auto;
    display: grid;
    gap: 4px;
    border-top: 1px solid var(--nav-line);
    padding-top: 12px;
    color: var(--nav-muted);
  }

  /* ---------- Phone ---------- */
  .top,
  .tabs {
    display: none;
  }

  @media (max-width: 991.98px) {
    .side {
      display: none;
    }

    .top {
      position: fixed;
      inset: 0 0 auto 0;
      z-index: 1040;
      height: 52px;
      padding: 0 8px 0 16px;
      display: flex;
      align-items: center;
      justify-content: space-between;
      border-bottom: 1px solid var(--nav-line);
    }

    .top span {
      display: flex;
    }

    .top a,
    .top button {
      width: 44px;
      height: 44px;
      display: grid;
      place-items: center;
      border: 0;
      background: transparent;
      font-size: 1.15rem;
    }

    .tabs {
      position: fixed;
      inset: auto 0 0 0;
      z-index: 1040;
      display: grid;
      grid-template-columns: repeat(7, minmax(0, 1fr));
      border-top: 1px solid var(--nav-line);
      padding-bottom: env(safe-area-inset-bottom);
    }

    .tabs a {
      min-height: 56px;
      display: grid;
      place-items: center;
      align-content: center;
      gap: 2px;
      /* Seven tabs: "Evenimente" must still fit on a 360px phone. */
      font-size: min(0.62rem, 2.5vw);
      min-width: 0;
      overflow: hidden;
      font-weight: 700;
      color: var(--nav-muted);
    }

    .tabs a i {
      font-size: 1.25rem;
    }

    .tabs a.active {
      color: var(--nav-accent);
      box-shadow: inset 0 3px 0 0 var(--nav-accent);
    }
  }
</style>
