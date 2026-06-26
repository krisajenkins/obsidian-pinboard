<script lang="ts">
  import { setIcon, type App } from "obsidian";
  import { DRAG_THRESHOLD } from "../constants";
  import type { Card } from "../types";
  import { renderMarkdown } from "./render-markdown";

  interface Props {
    app: App;
    card: Card;
    sourcePath: string;
    x?: number;
    y?: number;
    scale?: number;
    pinned?: boolean;
    linkActive?: boolean;
    onlinkdrag?: (detail: { heading: string; clientX: number; clientY: number }) => void;
    onlinkdrop?: (detail: { heading: string; clientX: number; clientY: number }) => void;
    onlinkcancel?: () => void;
    oninspect?: (detail: { heading: string; line: number }) => void;
    ontogglepin?: (detail: { heading: string }) => void;
    onremove?: (detail: { heading: string }) => void;
    onheight?: (detail: { heading: string; height: number }) => void;
  }

  let {
    app,
    card,
    sourcePath,
    x = 0,
    y = 0,
    scale = 1,
    pinned = false,
    linkActive = false,
    onlinkdrag,
    onlinkdrop,
    onlinkcancel,
    oninspect,
    ontogglepin,
    onremove,
    onheight,
  }: Props = $props();

  let cardHeight = $state(0);

  $effect(() => {
    if (cardHeight > 0) {
      onheight?.({ heading: card.heading, height: cardHeight });
    }
  });

  let isLinking = $state(false);
  let didMove = $state(false);
  let startX = 0;
  let startY = 0;

  const INTERACTIVE_SELECTORS = "a, button, input, textarea, select, details, summary";

  function handlePointerDown(e: PointerEvent) {
    if (e.button !== 0) return;
    if ((e.target as HTMLElement).closest(INTERACTIVE_SELECTORS)) return;
    e.stopPropagation();
    isLinking = true;
    didMove = false;
    startX = e.clientX;
    startY = e.clientY;
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
  }

  function handlePointerMove(e: PointerEvent) {
    if (!isLinking) return;
    const dx = e.clientX - startX;
    const dy = e.clientY - startY;
    if (!didMove && (Math.abs(dx) > DRAG_THRESHOLD || Math.abs(dy) > DRAG_THRESHOLD)) {
      didMove = true;
    }
    if (didMove) {
      onlinkdrag?.({ heading: card.heading, clientX: e.clientX, clientY: e.clientY });
    }
  }

  function handlePointerUp(e: PointerEvent) {
    if (!isLinking) return;
    isLinking = false;
    if (didMove) {
      onlinkdrop?.({ heading: card.heading, clientX: e.clientX, clientY: e.clientY });
    }
    didMove = false;
  }

  function handleLostCapture() {
    if (!isLinking) return;
    isLinking = false;
    didMove = false;
    onlinkcancel?.();
  }

  function handleDblClick(e: MouseEvent) {
    e.stopPropagation();
    oninspect?.({ heading: card.heading, line: card.line });
  }

  function stopPointerDown(e: PointerEvent) {
    e.stopPropagation();
  }

  function handlePin(e: MouseEvent) {
    e.stopPropagation();
    ontogglepin?.({ heading: card.heading });
  }

  function handleRemove(e: MouseEvent) {
    e.stopPropagation();
    onremove?.({ heading: card.heading });
  }

  /** Obsidian lucide icon into an element, kept in sync with `name`. */
  function icon(node: HTMLElement, name: string) {
    setIcon(node, name);
    return {
      update(next: string) {
        node.empty();
        setIcon(node, next);
      },
    };
  }
</script>

<div
  class="pinboard-card pinboard-level-{card.level}"
  class:pinboard-card-linking={isLinking && didMove}
  class:pinboard-card-link-active={linkActive}
  class:pinboard-card-pinned={pinned}
  style="transform: translate({x}px, {y}px)"
  bind:clientHeight={cardHeight}
  onpointerdown={handlePointerDown}
  onpointermove={handlePointerMove}
  onpointerup={handlePointerUp}
  onpointercancel={handleLostCapture}
  onlostpointercapture={handleLostCapture}
  ondblclick={handleDblClick}
  role="button"
  tabindex="0"
>
  <button
    class="pinboard-card-pin"
    class:pinboard-card-pin-on={pinned}
    onpointerdown={stopPointerDown}
    onclick={handlePin}
    title={pinned ? "Unpin (let relayout move this card)" : "Pin in place"}
    aria-label={pinned ? "Unpin card" : "Pin card in place"}
    use:icon={pinned ? "pin-off" : "pin"}
  ></button>
  <button
    class="pinboard-card-remove"
    onpointerdown={stopPointerDown}
    onclick={handleRemove}
    title="Remove from board"
    aria-label="Remove card from board"
    use:icon={"minus"}
  ></button>
  <div class="pinboard-card-heading">
    <div
      class="pinboard-card-heading-text"
      use:renderMarkdown={{ app, markdown: `${"#".repeat(card.level)} ${card.heading}`, sourcePath }}
    ></div>
  </div>
  {#if card.content}
    <div
      class="pinboard-card-body"
      use:renderMarkdown={{ app, markdown: card.content, sourcePath }}
    ></div>
  {/if}
</div>
