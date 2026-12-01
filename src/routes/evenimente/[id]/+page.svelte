<script lang="ts">
  import { onMount } from "svelte";
  import Seo from "$lib/components/Seo.svelte";
  import { getAllEvents, normalizeEvent, type Event } from "$lib/stores/events";

  export let data: { event: unknown };

  let allEvents: Event[] = [];

  $: currentEvent = normalizeEvent(data.event);
  $: relatedEvents = allEvents.filter((x) => x.id !== currentEvent.id).slice(0, 3);

  // Fixed time zone: the server renders this too and runs in UTC.
  const formatDate = (d: string | Date): string =>
    new Date(d).toLocaleDateString("ro-RO", {
      year: "numeric",
      month: "long",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      timeZone: "Europe/Bucharest",
    });

  onMount(async () => {
    allEvents = await getAllEvents();
  });
</script>

<Seo
  title={`${currentEvent.title} - DeSaga cu Legume`}
  description={currentEvent.description || `${currentEvent.title}, un eveniment DeSaga cu Legume.`}
  image={currentEvent.image_url ?? undefined}
/>

<div class="container py-5">
  <nav aria-label="breadcrumb" class="mb-4">
      <ol class="breadcrumb">
        <li class="breadcrumb-item"><a href="/">Acasă</a></li>
        <li class="breadcrumb-item"><a href="/evenimente">Evenimente</a></li>
        <li class="breadcrumb-item active" aria-current="page">
          {currentEvent.title}
        </li>
      </ol>
    </nav>

    <article class="row">
      <div class="col-lg-8">
        <header class="mb-4">
          <h1 class="h1 text-brown fw-bold mb-3">{currentEvent.title}</h1>

          <div class="d-flex flex-wrap gap-3 mb-4 text-secondary">
            <span
              ><i class="bi bi-calendar"></i>
              {formatDate(currentEvent.date)}</span
            >
            <span><i class="bi bi-geo-alt"></i> {currentEvent.location}</span>
          </div>

          {#if currentEvent.image_url}
            <img
              src={currentEvent.image_url}
              alt={currentEvent.title}
              class="img-fluid rounded shadow mb-4"
            />
          {/if}
        </header>

        <div class="content mb-5">
          <p class="lead text-secondary mb-4">{currentEvent.description}</p>
        </div>

        <div class="d-flex gap-2 mb-5">
          <a href="/evenimente" class="btn btn-outline-primary">
            <i class="bi bi-arrow-left"></i> Înapoi la evenimente
          </a>
        </div>
      </div>

      <div class="col-lg-4">
        {#if relatedEvents.length > 0}
          <h5 class="text-brown fw-bold mb-3">
            <i class="bi bi-arrow-left-right"></i> Evenimente similare
          </h5>

          {#each relatedEvents as item (item.id)}
            <a href={`/evenimente/${item.id}`} class="text-decoration-none">
              <div class="card mb-3 shadow-sm">
                {#if item.image_url}
                  <img
                    src={item.image_url}
                    class="card-img-top"
                    alt={item.title}
                  />
                {/if}
                <div class="card-body">
                  <h6 class="fw-bold text-brown">{item.title}</h6>
                  <p class="small text-secondary">{formatDate(item.date)}</p>
                </div>
              </div>
            </a>
          {/each}
        {/if}
      </div>
    </article>
</div>

<style>
  .text-brown {
    color: var(--ink) !important;
  }

  @media (max-width: 767.98px) {
    .container {
      padding-top: 1.25rem !important;
      padding-bottom: 1.5rem !important;
    }

    h1 {
      font-size: 1.45rem;
    }

    article :global(.img-fluid) {
      width: 100%;
      aspect-ratio: 16 / 9;
      object-fit: cover;
    }

    .lead {
      font-size: 1rem;
    }

    .card-img-top {
      aspect-ratio: 16 / 8;
      object-fit: cover;
    }
  }
</style>
