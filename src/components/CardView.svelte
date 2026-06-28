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
    dimmed?: boolean;
    onlinkdrag?: (detail: { heading: string; clientX: number; clientY: number }) => void;
    onlinkdrop?: (detail: { heading: string; clientX: number; clientY: number }) => void;
    onlinkcancel?: () => void;
    onmovedrag?: (detail: { heading: string; clientX: number; clientY: number }) => void;
    onmovedrop?: (detail: { heading: string; clientX: number; clientY: number }) => void;
    oninspect?: (detail: { heading: string; line: number }) => void;
    ontogglepin?: (detail: { heading: string }) => void;
    onremove?: (detail: { heading: string }) => void;
    onheight?: (detail: { heading: string; height: number }) => void;
    onhoverhighlight?: (detail: { heading: string }) => void;
    onhoverunhighlight?: () => void;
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
    dimmed = false,
    onlinkdrag,
    onlinkdrop,
    onlinkcancel,
    onmovedrag,
    onmovedrop,
    oninspect,
    ontogglepin,
    onremove,
    onheight,
    onhoverhighlight,
    onhoverunhighlight,
  }: Props = $props();

  let cardHeight = $state(0);

  $effect(() => {
    if (cardHeight > 0) {
      onheight?.({ heading: card.heading, height: cardHeight });
    }
  });

  // A card drag is one of two gestures, chosen at pointerdown by whether a
  // modifier is held: plain drag draws a link, Cmd/Ctrl-drag moves the card.
  let dragMode = $state<"link" | "move" | null>(null);
  let didMove = $state(false);
  let startX = 0;
  let startY = 0;

  const INTERACTIVE_SELECTORS = "a, button, input, textarea, select, details, summary";

  function handlePointerDown(e: PointerEvent) {
    if (e.button !== 0) return;
    if ((e.target as HTMLElement).closest(INTERACTIVE_SELECTORS)) return;
    e.stopPropagation();
    dragMode = e.metaKey || e.ctrlKey ? "move" : "link";
    didMove = false;
    startX = e.clientX;
    startY = e.clientY;
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
  }

  function handlePointerMove(e: PointerEvent) {
    if (!dragMode) {
      // Cmd/Ctrl-hover highlights this card and its links (see Canvas).
      if (e.metaKey || e.ctrlKey) onhoverhighlight?.({ heading: card.heading });
      else onhoverunhighlight?.();
      return;
    }
    const dx = e.clientX - startX;
    const dy = e.clientY - startY;
    if (!didMove && (Math.abs(dx) > DRAG_THRESHOLD || Math.abs(dy) > DRAG_THRESHOLD)) {
      didMove = true;
    }
    if (didMove) {
      const detail = { heading: card.heading, clientX: e.clientX, clientY: e.clientY };
      if (dragMode === "move") onmovedrag?.(detail);
      else onlinkdrag?.(detail);
    }
  }

  function handlePointerUp(e: PointerEvent) {
    if (!dragMode) return;
    if (didMove) {
      const detail = { heading: card.heading, clientX: e.clientX, clientY: e.clientY };
      if (dragMode === "move") onmovedrop?.(detail);
      else onlinkdrop?.(detail);
    }
    dragMode = null;
    didMove = false;
  }

  function handlePointerLeave() {
    onhoverunhighlight?.();
  }

  function handleLostCapture() {
    if (!dragMode) return;
    if (dragMode === "link") onlinkcancel?.();
    dragMode = null;
    didMove = false;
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
  class:pinboard-card-linking={dragMode === "link" && didMove}
  class:pinboard-card-moving={dragMode === "move" && didMove}
  class:pinboard-card-link-active={linkActive}
  class:pinboard-card-pinned={pinned}
  class:pinboard-card-dimmed={dimmed}
  style="transform: translate({x}px, {y}px)"
  bind:clientHeight={cardHeight}
  onpointerdown={handlePointerDown}
  onpointermove={handlePointerMove}
  onpointerup={handlePointerUp}
  onpointerleave={handlePointerLeave}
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
