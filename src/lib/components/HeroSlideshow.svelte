<script lang="ts">
  // The hero photo panel, as a slow gallery of real product photographs.
  //
  // Deliberately NOT ProductImageSlideshow: that one is a product-detail
  // control (thumbnail strip, arrows, counter, its own aspect-ratio box) and
  // it is wired into the cart/card/detail flows. A hero wants the opposite -
  // no chrome to speak of, a long crossfade, and a caption that reads like a
  // market board label. Keeping them separate means the product pages cannot
  // regress when the hero gets restyled.
  import { onDestroy, onMount } from 'svelte';
  import { fallbackImage, optimizedImageUrl } from '$lib/images';
  import type { HeroSlide } from '$lib/hero-slides';

  export let slides: HeroSlide[] = [];
  /** Time each photo holds before the crossfade to the next one. */
  export let intervalMs = 5200;
  /** Fallback alt text for slides that do not carry their own. */
  export let alt = '';

  let activeIndex = 0;
  // Reactive statements also run on the server, and schedule() reaches for
  // window. Nothing autoplays until the component is actually in a browser.
  let mounted = false;
  let paused = false;
  let hovering = false;
  let documentHidden = false;
  let reducedMotion = false;
  let timer: number | null = null;
  let lastSignature = '';

  // The zoom+crossfade is the whole point of the component, so when the user
  // asks for less motion we drop to a plain cut and stop autoplaying entirely.
  // Everything stays reachable through the ticks.
  $: running =
    mounted && !paused && !hovering && !documentHidden && !reducedMotion && slides.length > 1;
  $: signature = slides.map((slide) => slide.url).join('|');

  function clearTimer() {
    if (timer !== null) {
      window.clearInterval(timer);
      timer = null;
    }
  }

  /**
   * Restarts the dwell timer. Takes its inputs as arguments rather than
   * closing over them so the reactive statement below has a real dependency
   * list - a new slide set restarts the dwell instead of inheriting whatever
   * was left of the previous one's.
   */
  function schedule(active: boolean, dwell: number, key: string) {
    clearTimer();
    if (!active || !key) return;

    timer = window.setInterval(() => {
      activeIndex = (activeIndex + 1) % slides.length;
    }, dwell);
  }

  function goTo(index: number) {
    if (slides.length === 0) return;
    activeIndex = (index + slides.length) % slides.length;
    // Restart the dwell so a tapped slide gets its full time, not the
    // remainder of the one it interrupted.
    schedule(running, intervalMs, signature);
  }

  onMount(() => {
    mounted = true;

    const motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
    reducedMotion = motionQuery.matches;

    const onMotionChange = (event: MediaQueryListEvent) => {
      reducedMotion = event.matches;
    };
    const onVisibility = () => {
      documentHidden = document.hidden;
    };

    motionQuery.addEventListener('change', onMotionChange);
    document.addEventListener('visibilitychange', onVisibility);
    documentHidden = document.hidden;

    return () => {
      motionQuery.removeEventListener('change', onMotionChange);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  });

  onDestroy(clearTimer);

  // Restart cleanly when the caller swaps the slide set - the home page loads
  // its products after mount, so this fires on every visit.
  $: if (signature !== lastSignature) {
    lastSignature = signature;
    activeIndex = 0;
  }

  $: if (slides.length > 0 && activeIndex >= slides.length) {
    activeIndex = 0;
  }

  // Keep the interval in step with whatever currently gates playback.
  $: schedule(running, intervalMs, signature);

  $: activeSlide = slides[activeIndex];
  // Only the immediate neighbour is worth fetching ahead of time; the rest
  // stay lazy so a long catalog does not turn the hero into a download.
  $: nextIndex = slides.length > 1 ? (activeIndex + 1) % slides.length : -1;

  // Six full-resolution originals in a header is a payload problem. Remote
  // catalog photos get a hero-sized render; local /images files pass through
  // optimizedImageUrl untouched.
  function heroSrc(url: string) {
    return optimizedImageUrl(url, { width: 1200, height: 900, quality: 80 });
  }
</script>

{#if slides.length > 0}
  <div
    class="hero-show"
    role="group"
    aria-roledescription="carusel"
    aria-label="Fotografii produse disponibile"
    on:pointerenter={() => (hovering = true)}
    on:pointerleave={() => (hovering = false)}
    on:focusin={() => (hovering = true)}
    on:focusout={() => (hovering = false)}
  >
    <div class="frames">
      {#each slides as slide, index (slide.url)}
        <div class="frame" class:is-active={index === activeIndex} aria-hidden={index !== activeIndex}>
          <img
            src={heroSrc(slide.url)}
            alt={index === activeIndex ? (slide.alt ?? slide.label ?? alt) : ''}
            loading={index === 0 ? 'eager' : 'lazy'}
            fetchpriority={index === 0 ? 'high' : index === nextIndex ? 'low' : 'auto'}
            decoding="async"
            on:error={fallbackImage}
          />
        </div>
      {/each}

      <!-- A soft floor under the caption. The photographs vary wildly in
           brightness and a plain label sat unreadable on the pale ones. -->
      <div class="veil" aria-hidden="true"></div>
    </div>

    <div class="foot">
      {#if activeSlide?.label}
        <div class="caption">
          <svelte:element
            this={activeSlide.href ? 'a' : 'span'}
            class="caption-plate"
            href={activeSlide.href}
          >
            <span class="caption-dot" aria-hidden="true"></span>
            <span class="caption-text">
              <span class="caption-label">{activeSlide.label}</span>
              {#if activeSlide.meta}
                <span class="caption-meta">{activeSlide.meta}</span>
              {/if}
            </span>
            {#if activeSlide.href}
              <i class="bi bi-arrow-right caption-arrow" aria-hidden="true"></i>
            {/if}
          </svelte:element>
        </div>
      {/if}

      {#if slides.length > 1}
        <div class="controls">
        <div class="ticks">
          {#each slides as slide, index (slide.url)}
            <button
              type="button"
              class="tick"
              class:is-active={index === activeIndex}
              aria-label={slide.label ? `Arată ${slide.label}` : `Arată imaginea ${index + 1}`}
              aria-current={index === activeIndex ? 'true' : undefined}
              on:click={() => goTo(index)}
            >
              <span class="tick-rail">
                {#if index === activeIndex && running}
                  {#key activeIndex}
                    <span class="tick-fill" style={`--dwell:${intervalMs}ms`}></span>
                  {/key}
                {:else if index === activeIndex}
                  <span class="tick-fill tick-fill--held"></span>
                {/if}
              </span>
            </button>
          {/each}
        </div>

        {#if !reducedMotion}
          <!-- WCAG 2.2.2: the photos move on their own for longer than five
               seconds, so there has to be a way to stop them. -->
          <button
            type="button"
            class="playpause"
            aria-label={paused ? 'Pornește derularea fotografiilor' : 'Oprește derularea fotografiilor'}
            aria-pressed={paused}
            on:click={() => (paused = !paused)}
          >
            <i class={paused ? 'bi bi-play-fill' : 'bi bi-pause-fill'} aria-hidden="true"></i>
          </button>
        {/if}
        </div>
      {/if}
    </div>
  </div>
{/if}

<style>
  .hero-show {
    position: relative;
    width: 100%;
    height: 100%;
    isolation: isolate;
  }

  .frames {
    position: absolute;
    inset: 0;
    overflow: hidden;
    background: var(--paper-2);
  }

  .frame {
    position: absolute;
    inset: 0;
    opacity: 0;
    /* The long fade is what separates "gallery" from "carousel widget". */
    transition: opacity 1100ms ease;
  }

  .frame.is-active {
    opacity: 1;
  }

  .frame img {
    display: block;
    width: 100%;
    height: 100%;
    object-fit: cover;
    transform: scale(1.008);
    transform-origin: 52% 48%;
    transition: transform 900ms ease;
  }

  /* Slow push-in over the whole dwell. Small enough that you register it as
     depth rather than as an animation. */
  .frame.is-active img {
    transform: scale(1.062);
    transition: transform 7200ms linear;
  }

  .veil {
    position: absolute;
    inset: 0;
    pointer-events: none;
    background: linear-gradient(
      to top,
      rgba(20, 16, 12, 0.52) 0%,
      rgba(20, 16, 12, 0.24) 26%,
      rgba(20, 16, 12, 0) 54%
    );
  }

  /* Caption and controls stack in one column pinned to the bottom. They used
     to be two absolutely positioned layers and the caption plate sat on top
     of - and swallowed the clicks of - the first two tick rails. */
  .foot {
    position: absolute;
    left: var(--space-3);
    right: var(--space-3);
    bottom: var(--space-2);
    z-index: 2;
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    gap: var(--space-1);
  }

  .caption {
    max-width: 100%;
    min-width: 0;
  }

  /* Paper plate, not frosted glass - it matches the market-board language the
     rest of the hero uses. */
  .caption-plate {
    display: inline-flex;
    align-items: center;
    gap: var(--space-3);
    max-width: 100%;
    min-height: 44px;
    padding: var(--space-2) var(--space-3);
    border: 1px solid var(--line);
    border-radius: var(--radius);
    background: var(--paper);
    color: var(--ink);
    text-decoration: none;
    box-shadow: 0 6px 18px rgba(20, 16, 12, 0.18);
  }

  .caption-dot {
    flex: 0 0 auto;
    width: 7px;
    height: 7px;
    border-radius: var(--radius-full);
    background: var(--tomato);
  }

  .caption-text {
    min-width: 0;
    display: flex;
    flex-direction: column;
    gap: 1px;
  }

  .caption-label {
    font-family: var(--font-display);
    font-size: var(--text-sm);
    font-weight: 700;
    line-height: var(--leading-snug);
    color: var(--ink);
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .caption-meta {
    font-size: var(--text-xs);
    line-height: var(--leading-snug);
    color: var(--ink-3);
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .caption-arrow {
    flex: 0 0 auto;
    color: var(--tomato-ink);
    font-size: 0.85rem;
    transition: transform 0.16s ease;
  }

  a.caption-plate:hover,
  a.caption-plate:focus-visible {
    border-color: var(--line-strong);
    outline: none;
  }

  a.caption-plate:hover .caption-label,
  a.caption-plate:focus-visible .caption-label {
    color: var(--tomato-deep);
  }

  a.caption-plate:hover .caption-arrow,
  a.caption-plate:focus-visible .caption-arrow {
    transform: translateX(3px);
  }

  a.caption-plate:focus-visible {
    box-shadow:
      0 6px 18px rgba(20, 16, 12, 0.18),
      0 0 0 3px rgba(181, 42, 47, 0.35);
  }

  .controls {
    width: 100%;
    display: flex;
    align-items: center;
    gap: var(--space-2);
  }

  .ticks {
    display: flex;
    align-items: center;
    gap: 5px;
    flex: 1 1 auto;
    min-width: 0;
  }

  /* The rail is 3px but the button around it keeps a 44px touch target. */
  .tick {
    flex: 1 1 0;
    min-width: 0;
    max-width: 56px;
    height: 44px;
    padding: 0;
    border: 0;
    background: none;
    cursor: pointer;
    display: flex;
    align-items: center;
  }

  .tick-rail {
    position: relative;
    display: block;
    width: 100%;
    height: 3px;
    border-radius: var(--radius-full);
    background: rgba(255, 255, 255, 0.42);
    overflow: hidden;
  }

  .tick.is-active .tick-rail {
    background: rgba(255, 255, 255, 0.6);
  }

  .tick:hover .tick-rail,
  .tick:focus-visible .tick-rail {
    background: rgba(255, 255, 255, 0.85);
  }

  .tick:focus-visible {
    outline: 2px solid rgba(255, 255, 255, 0.9);
    outline-offset: 3px;
    border-radius: var(--radius-sm);
  }

  .tick-fill {
    position: absolute;
    inset: 0 auto 0 0;
    display: block;
    width: 0;
    border-radius: inherit;
    background: var(--tomato);
    animation: tick-run var(--dwell, 5200ms) linear forwards;
  }

  /* Paused, or a set that is not advancing: show the slide as claimed rather
     than leaving the rail empty. */
  .tick-fill--held {
    width: 100%;
    animation: none;
  }

  @keyframes tick-run {
    from {
      width: 0;
    }
    to {
      width: 100%;
    }
  }

  .playpause {
    flex: 0 0 auto;
    width: 32px;
    height: 32px;
    display: grid;
    place-items: center;
    padding: 0;
    border: 1px solid rgba(255, 255, 255, 0.55);
    border-radius: var(--radius-full);
    background: rgba(20, 16, 12, 0.42);
    color: #fff;
    font-size: 0.9rem;
    cursor: pointer;
    transition:
      background 0.16s ease,
      border-color 0.16s ease;
  }

  .playpause:hover,
  .playpause:focus-visible {
    background: rgba(20, 16, 12, 0.62);
    border-color: rgba(255, 255, 255, 0.9);
    outline: none;
  }

  .playpause:focus-visible {
    box-shadow: 0 0 0 3px rgba(255, 255, 255, 0.55);
  }

  /* Phones: the caption is the useful part, the rails shrink out of the way. */
  @media (max-width: 575.98px) {
    .caption-plate {
      gap: var(--space-2);
      padding: var(--space-2);
    }

    .tick {
      max-width: 40px;
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .frame,
    .frame img,
    .frame.is-active img,
    .caption-arrow,
    .playpause {
      transition: none;
    }

    .frame.is-active img {
      transform: scale(1);
    }

    .tick-fill {
      animation: none;
      width: 100%;
    }
  }
</style>
