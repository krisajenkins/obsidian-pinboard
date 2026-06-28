<script lang="ts">
  import { Platform, setIcon, type App } from "obsidian";
  import { onDestroy } from "svelte";
  import { fade } from "svelte/transition";
  import {
    CARD_HEIGHT,
    CARD_WIDTH,
    CLUSTER_GUTTER,
    EDGE_MAX_SAG,
    EDGE_SAG_RATIO,
    FIT_MIN_SCALE,
    FIT_PADDING,
    MAX_SCALE,
    MAX_STRETCH,
    MIN_SCALE,
    PAN_STEP,
    RELAYOUT_ANIM_MS,
    STRETCH_DAMP,
  } from "../constants";
  import { computeLayout } from "../cola-layout";
  import { packComponents, stretchToAspect, type Size } from "../cluster-pack";
  import { computeFitView, cardsBoundingBox, type SizedCard } from "../fit-view";
  import { dispatchKeymap, type Keymap } from "../keymap";
  import type { Card, CardPositions, Edge, Position, Viewport } from "../types";
  import CardView from "./CardView.svelte";
  import KeyboardHelp from "./KeyboardHelp.svelte";

  interface Props {
    app: App;
    cards: Card[];
    sourcePath: string;
    positions?: CardPositions;
    edges?: Edge[];
    pinned?: Set<string>;
    viewport?: Viewport;
    fitAllTrigger?: number;
    relayoutTrigger?: number;
    getViewportCenter?: (fn: () => Position) => void;
    getKeydownHandler?: (fn: (e: KeyboardEvent) => void) => void;
    onaddedge?: (detail: { a: string; b: string }) => void;
    onremoveedge?: (detail: { a: string; b: string }) => void;
    onmovecard?: (detail: { heading: string; position: Position }) => void;
    ontogglepin?: (detail: { heading: string }) => void;
    onremovecard?: (detail: { heading: string }) => void;
    oninspect?: (detail: { heading: string; line: number }) => void;
    onpositionschange?: (positions: CardPositions) => void;
    onviewportchange?: (viewport: Viewport) => void;
    onrelayout?: () => void;
    onfitall?: () => void;
  }

  let {
    app,
    cards,
    sourcePath,
    positions = {},
    edges = [],
    pinned = new Set(),
    viewport,
    fitAllTrigger = 0,
    relayoutTrigger = 0,
    getViewportCenter,
    getKeydownHandler,
    onaddedge,
    onremoveedge,
    onmovecard,
    ontogglepin,
    onremovecard,
    oninspect,
    onpositionschange,
    onviewportchange,
    onrelayout,
    onfitall,
  }: Props = $props();

  let offsetX = $state(viewport?.offsetX ?? 0);
  let offsetY = $state(viewport?.offsetY ?? 0);
  let scale = $state(viewport?.scale ?? 1);

  let isPanning = $state(false);
  let panStartX = 0;
  let panStartY = 0;
  let smoothTransition = $state(false);
  let showHelp = $state(false);

  let viewportEl: HTMLDivElement;
  let viewportWidth = $state(0);
  let viewportHeight = $state(0);

  let cardHeights = $state<Record<string, number>>({});

  function handleHeight(detail: { heading: string; height: number }) {
    cardHeights[detail.heading] = detail.height;
  }

  // ----- Position display & relayout animation -----

  let displayPositions = $state<CardPositions>({});
  let animating = false;
  let rafId: number | undefined;

  // Mirror incoming positions onto the display layer, except while a relayout
  // animation is running (the animation owns displayPositions during that time).
  $effect(() => {
    const p = positions;
    if (!animating) displayPositions = { ...p };
  });

  function easeInOut(t: number): number {
    return t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
  }

  function animateTo(target: CardPositions) {
    const from: CardPositions = { ...displayPositions };
    const startTime = performance.now();
    animating = true;
    if (rafId !== undefined) cancelAnimationFrame(rafId);

    const step = (now: number) => {
      const t = Math.min(1, (now - startTime) / RELAYOUT_ANIM_MS);
      const e = easeInOut(t);
      const next: CardPositions = {};
      for (const h in target) {
        const a = from[h] ?? target[h];
        const b = target[h];
        next[h] = { x: a.x + (b.x - a.x) * e, y: a.y + (b.y - a.y) * e };
      }
      displayPositions = next;
      if (t < 1) {
        rafId = requestAnimationFrame(step);
      } else {
        displayPositions = { ...target };
        animating = false;
        rafId = undefined;
      }
    };
    rafId = requestAnimationFrame(step);
  }

  function boundingBox(positions: CardPositions) {
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    for (const card of cards) {
      const p = positions[card.heading];
      if (!p) continue;
      const { w, h } = cardSize(card.heading);
      minX = Math.min(minX, p.x);
      minY = Math.min(minY, p.y);
      maxX = Math.max(maxX, p.x + w);
      maxY = Math.max(maxY, p.y + h);
    }
    return minX === Infinity ? null : { minX, minY, maxX, maxY };
  }

  /** Shift every position so the layout's bounding box is centred on (cx, cy). */
  function recenter(positions: CardPositions, cx: number, cy: number): CardPositions {
    const box = boundingBox(positions);
    if (!box) return positions;
    const dx = cx - (box.minX + box.maxX) / 2;
    const dy = cy - (box.minY + box.maxY) / 2;
    const out: CardPositions = {};
    for (const h in positions) out[h] = { x: positions[h].x + dx, y: positions[h].y + dy };
    return out;
  }

  function relayout() {
    if (cards.length === 0) return;
    onrelayout?.();
    // Where the board sits right now — we re-anchor the new layout here so a
    // relayout never shifts the camera (anchoring to the existing centre rather
    // than the viewport centre keeps drift bounded without yanking content to
    // the middle of the screen).
    const beforeBox = boundingBox(displayPositions);
    let target = computeLayout(cards, cardHeights, edges, displayPositions, pinned);
    // Pinned cards are the anchor; only repack/recentre when nothing is pinned.
    // Otherwise: tile connected clusters apart (so they don't interleave) into
    // a roughly window-shaped arrangement, then re-anchor it where it was.
    if (pinned.size === 0) {
      const headings = cards.map((c) => c.heading);
      const sizes: Record<string, Size> = {};
      for (const card of cards) sizes[card.heading] = cardSize(card.heading);
      const aspect =
        viewportWidth > 0 && viewportHeight > 0 ? viewportWidth / viewportHeight : 1;
      // 1. Tile connected clusters apart so they never interleave.
      target = packComponents(headings, target, sizes, edges, aspect, CLUSTER_GUTTER);
      // 2. Stretch the whole board toward the window's aspect ratio (a single
      //    big cluster is often portrait; this widens it to use the space).
      target = stretchToAspect(headings, target, sizes, aspect, MAX_STRETCH, STRETCH_DAMP);
      // 3. Re-anchor on the board's current centre so the camera stays put.
      if (beforeBox) {
        const cx = (beforeBox.minX + beforeBox.maxX) / 2;
        const cy = (beforeBox.minY + beforeBox.maxY) / 2;
        target = recenter(target, cx, cy);
      }
    }
    animateTo(target);
    onpositionschange?.(target);
  }

  let lastRelayoutTrigger = $state(0);
  $effect(() => {
    if (relayoutTrigger !== lastRelayoutTrigger) {
      lastRelayoutTrigger = relayoutTrigger;
      relayout();
    }
  });

  // ----- Geometry helpers -----

  function cardSize(heading: string): { w: number; h: number } {
    return { w: CARD_WIDTH, h: cardHeights[heading] ?? CARD_HEIGHT };
  }

  function cardCenter(heading: string): Position | null {
    const pos = displayPositions[heading];
    if (!pos) return null;
    const { w, h } = cardSize(heading);
    return { x: pos.x + w / 2, y: pos.y + h / 2 };
  }

  function screenToCanvas(clientX: number, clientY: number): Position {
    const rect = viewportEl.getBoundingClientRect();
    return {
      x: (clientX - rect.left - offsetX) / scale,
      y: (clientY - rect.top - offsetY) / scale,
    };
  }

  function cardAt(clientX: number, clientY: number): string | null {
    const p = screenToCanvas(clientX, clientY);
    for (const card of cards) {
      const pos = displayPositions[card.heading];
      if (!pos) continue;
      const { w, h } = cardSize(card.heading);
      if (p.x >= pos.x && p.x <= pos.x + w && p.y >= pos.y && p.y <= pos.y + h) {
        return card.heading;
      }
    }
    return null;
  }

  // ----- Edge geometry (for rendering) -----

  let visibleHeadings = $derived(new Set(cards.map((c) => c.heading)));

  let edgeGeometry = $derived.by(() => {
    const result: {
      edge: Edge;
      d: string;
      mx: number;
      my: number;
    }[] = [];
    for (const edge of edges) {
      const [a, b] = edge;
      if (!visibleHeadings.has(a) || !visibleHeadings.has(b)) continue;
      const ca = cardCenter(a);
      const cb = cardCenter(b);
      if (!ca || !cb) continue;
      // Let the string droop like real yarn pinned between two points: a
      // quadratic curve whose control point is pulled downward by gravity.
      const dist = Math.hypot(cb.x - ca.x, cb.y - ca.y);
      const sag = Math.min(EDGE_MAX_SAG, dist * EDGE_SAG_RATIO);
      const cx = (ca.x + cb.x) / 2;
      const cy = (ca.y + cb.y) / 2 + sag;
      result.push({
        edge,
        d: `M ${ca.x} ${ca.y} Q ${cx} ${cy} ${cb.x} ${cb.y}`,
        // The lowest point of the curve sits at half the control offset.
        mx: cx,
        my: (ca.y + cb.y) / 2 + sag / 2,
      });
    }
    return result;
  });

  // ----- Link drag (drawing a string from one card to another) -----

  let linking = $state<{ source: string; x: number; y: number } | null>(null);

  function handleLinkDrag(detail: { heading: string; clientX: number; clientY: number }) {
    const p = screenToCanvas(detail.clientX, detail.clientY);
    linking = { source: detail.heading, x: p.x, y: p.y };
  }

  function handleLinkDrop(detail: { heading: string; clientX: number; clientY: number }) {
    if (linking) {
      const target = cardAt(detail.clientX, detail.clientY);
      if (target && target !== detail.heading) {
        onaddedge?.({ a: detail.heading, b: target });
      }
    }
    linking = null;
  }

  function handleLinkCancel() {
    linking = null;
  }

  let linkSourceCenter = $derived(linking ? cardCenter(linking.source) : null);

  // ----- Card move drag (Cmd/Ctrl-drag a card to a fixed spot) -----

  // The grab offset (card top-left → pointer, in canvas units) is captured on
  // the first move event so the card tracks the cursor without jumping.
  let movingCard: { heading: string; dx: number; dy: number } | null = null;

  function handleMoveDrag(detail: { heading: string; clientX: number; clientY: number }) {
    const p = screenToCanvas(detail.clientX, detail.clientY);
    if (!movingCard || movingCard.heading !== detail.heading) {
      const pos = displayPositions[detail.heading] ?? { x: p.x, y: p.y };
      movingCard = { heading: detail.heading, dx: p.x - pos.x, dy: p.y - pos.y };
    }
    // Move only this card; other positions are untouched. Direct assignment is
    // safe because the positions→display mirror effect only fires when the
    // `positions` prop changes, which it doesn't during a drag.
    displayPositions = {
      ...displayPositions,
      [movingCard.heading]: { x: p.x - movingCard.dx, y: p.y - movingCard.dy },
    };
  }

  function handleMoveDrop(detail: { heading: string; clientX: number; clientY: number }) {
    handleMoveDrag(detail);
    const pos = displayPositions[detail.heading];
    movingCard = null;
    if (pos) onmovecard?.({ heading: detail.heading, position: pos });
  }

  // ----- Edge hover / delete -----

  let hoveredEdge = $state<number | null>(null);
  let clearTimer: number | undefined;

  function hoverEdge(i: number) {
    if (clearTimer !== undefined) {
      clearTimeout(clearTimer);
      clearTimer = undefined;
    }
    hoveredEdge = i;
  }

  function unhoverEdge() {
    if (clearTimer !== undefined) clearTimeout(clearTimer);
    clearTimer = window.setTimeout(() => {
      hoveredEdge = null;
      clearTimer = undefined;
    }, 140);
  }

  function deleteEdge(edge: Edge) {
    hoveredEdge = null;
    onremoveedge?.({ a: edge[0], b: edge[1] });
  }

  // The two cards at the ends of the hovered edge. While an edge is hovered,
  // every other card and edge dims so the linked pair stands out in a dense
  // network.
  let highlightedPair = $derived.by(() => {
    if (hoveredEdge === null) return null;
    const g = edgeGeometry[hoveredEdge];
    if (!g) return null;
    return new Set(g.edge);
  });

  // Cmd/Ctrl-hovering a card highlights it and everything it links to, the
  // same dimming as edge hover but for a card's whole neighbourhood.
  let hoveredCard = $state<string | null>(null);

  let highlightedNeighbourhood = $derived.by(() => {
    if (hoveredCard === null) return null;
    const set = new Set<string>([hoveredCard]);
    for (const edge of edges) {
      if (edge[0] === hoveredCard) set.add(edge[1]);
      else if (edge[1] === hoveredCard) set.add(edge[0]);
    }
    return set;
  });

  // Either highlight source dims the cards and edges it leaves out. A card
  // dims unless it's in the set; an edge dims unless both its endpoints are.
  let highlighted = $derived(highlightedPair ?? highlightedNeighbourhood);

  function cardDimmed(heading: string): boolean {
    return highlighted !== null && !highlighted.has(heading);
  }

  function edgeDimmed(edge: Edge): boolean {
    return highlighted !== null && !(highlighted.has(edge[0]) && highlighted.has(edge[1]));
  }

  // ----- Pan / zoom -----

  function handleWheel(e: WheelEvent) {
    e.preventDefault();
    if (e.ctrlKey || e.metaKey) {
      const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
      const cursorX = e.clientX - rect.left;
      const cursorY = e.clientY - rect.top;
      const newScale = clamp(scale * (1 - e.deltaY * 0.005), MIN_SCALE, MAX_SCALE);
      offsetX = cursorX - (cursorX - offsetX) * (newScale / scale);
      offsetY = cursorY - (cursorY - offsetY) * (newScale / scale);
      scale = newScale;
    } else {
      offsetX -= e.deltaX;
      offsetY -= e.deltaY;
    }
  }

  function handlePointerDown(e: PointerEvent) {
    if (e.button !== 0 && e.button !== 1) return;
    e.preventDefault();
    isPanning = true;
    panStartX = e.clientX - offsetX;
    panStartY = e.clientY - offsetY;
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
  }

  function handlePointerMove(e: PointerEvent) {
    if (!isPanning) return;
    offsetX = e.clientX - panStartX;
    offsetY = e.clientY - panStartY;
  }

  function handlePointerUp() {
    isPanning = false;
  }

  function clamp(value: number, min: number, max: number): number {
    return Math.min(Math.max(value, min), max);
  }

  // ----- Fit to view -----

  function fitCards() {
    const vw = viewportEl?.clientWidth ?? viewportWidth;
    const vh = viewportEl?.clientHeight ?? viewportHeight;
    if (cards.length === 0 || vw <= 0 || vh <= 0) return;

    const sized: SizedCard[] = [];
    for (const card of cards) {
      const pos = displayPositions[card.heading];
      if (!pos) continue;
      const { w, h } = cardSize(card.heading);
      sized.push({ x: pos.x, y: pos.y, w, h });
    }
    const box = cardsBoundingBox(sized);
    if (!box) return;
    onfitall?.();

    const view = computeFitView(box, {
      viewportWidth: vw,
      viewportHeight: vh,
      padding: FIT_PADDING,
      minScale: FIT_MIN_SCALE,
      maxScale: MAX_SCALE,
    });
    smoothTransition = true;
    scale = view.scale;
    offsetX = view.offsetX;
    offsetY = view.offsetY;
  }

  // On the initial trigger, restore a saved viewport if we have one; otherwise
  // fit everything. Subsequent triggers (the "Fit" button / `f`) always fit.
  let lastFitAllTrigger = $state(0);
  let firstFit = true;
  $effect(() => {
    if (fitAllTrigger !== lastFitAllTrigger) {
      lastFitAllTrigger = fitAllTrigger;
      if (firstFit && viewport) {
        smoothTransition = true;
        offsetX = viewport.offsetX;
        offsetY = viewport.offsetY;
        scale = viewport.scale;
      } else {
        fitCards();
      }
      firstFit = false;
      viewportReady = true;
    }
  });

  // ----- Viewport persistence -----

  let viewportReady = false;
  let viewportTimer: number | undefined;
  $effect(() => {
    const vp: Viewport = { offsetX, offsetY, scale };
    if (!viewportReady) return;
    if (viewportTimer !== undefined) clearTimeout(viewportTimer);
    viewportTimer = window.setTimeout(() => onviewportchange?.(vp), 300);
  });

  function viewportCenter(): Position {
    const vw = viewportEl?.clientWidth ?? viewportWidth;
    const vh = viewportEl?.clientHeight ?? viewportHeight;
    return {
      x: (vw / 2 - offsetX) / scale - CARD_WIDTH / 2,
      y: (vh / 2 - offsetY) / scale - CARD_HEIGHT / 2,
    };
  }

  $effect(() => {
    getViewportCenter?.(viewportCenter);
  });

  onDestroy(() => {
    if (rafId !== undefined) cancelAnimationFrame(rafId);
    if (viewportTimer !== undefined) clearTimeout(viewportTimer);
    if (clearTimer !== undefined) clearTimeout(clearTimer);
  });

  // ----- Keyboard -----

  export const canvasKeymap: Keymap = new Map([
    ["f", { description: "Fit all cards to the window", handler() { fitCards(); } }],
    ["r", { description: "Relayout (force-directed)", handler() { relayout(); } }],
    ["arrowleft", { description: "Pan left", handler(e) { e.preventDefault(); offsetX += PAN_STEP; } }],
    ["arrowright", { description: "Pan right", handler(e) { e.preventDefault(); offsetX -= PAN_STEP; } }],
    ["arrowup", { description: "Pan up", handler(e) { e.preventDefault(); offsetY += PAN_STEP; } }],
    ["arrowdown", { description: "Pan down", handler(e) { e.preventDefault(); offsetY -= PAN_STEP; } }],
    ["shift+?", { description: "Toggle keyboard shortcuts", handler() { showHelp = !showHelp; } }],
  ]);

  function handleKeyDown(e: KeyboardEvent) {
    dispatchKeymap(canvasKeymap, e);
  }

  // Expose the key handler to the parent so it can be attached at the whole-view
  // root. That way the shortcuts fire no matter where focus sits inside the view
  // (canvas, a card, or a toolbar button), not only when the viewport is focused.
  $effect(() => {
    getKeydownHandler?.(handleKeyDown);
  });

  /** Render a lucide icon into an element (perfectly centrable via flexbox). */
  function icon(node: HTMLElement, name: string) {
    setIcon(node, name);
  }
</script>

<!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
<div
  class="pinboard-viewport"
  bind:this={viewportEl}
  bind:clientWidth={viewportWidth}
  bind:clientHeight={viewportHeight}
  class:pinboard-panning={isPanning}
  class:pinboard-linking={linking !== null}
  onwheel={handleWheel}
  onpointerdown={handlePointerDown}
  onpointermove={handlePointerMove}
  onpointerup={handlePointerUp}
  onpointercancel={handlePointerUp}
  onlostpointercapture={handlePointerUp}
  role="application"
  tabindex="-1"
>
  {#if showHelp}
    <KeyboardHelp
      keymaps={[canvasKeymap]}
      extraHints={[
        { key: "drag card", description: "Draw a link to another card" },
        {
          key: (Platform.isMacOS ? "Cmd" : "Ctrl") + "+drag card",
          description: "Move card to a fixed spot (anchors it for the next relayout)",
        },
        { key: (Platform.isMacOS ? "Cmd" : "Ctrl") + "+wheel", description: "Zoom" },
        { key: "drag bg", description: "Pan" },
        { key: "dbl-click", description: "Jump to section in document" },
      ]}
      onclose={() => { showHelp = false; }}
    />
  {/if}

  <!-- HTML delete handles, in viewport (screen) space so they stay a constant size -->
  {#each edgeGeometry as g, i}
    {#if hoveredEdge === i}
      <button
        class="pinboard-edge-delete"
        style="left: {g.mx * scale + offsetX}px; top: {g.my * scale + offsetY}px"
        onpointerdown={(e) => e.stopPropagation()}
        onpointerenter={() => hoverEdge(i)}
        onpointerleave={unhoverEdge}
        onclick={() => deleteEdge(g.edge)}
        title="Delete link"
        aria-label="Delete link"
        use:icon={"x"}
      ></button>
    {/if}
  {/each}

  <!-- svelte-ignore a11y_no_static_element_interactions -->
  <div
    class="pinboard-canvas"
    class:smooth-transition={smoothTransition}
    style="transform: translate({offsetX}px, {offsetY}px) scale({scale}); transform-origin: 0 0"
    ontransitionend={() => { smoothTransition = false; }}
  >
    <svg class="pinboard-edges" width="1" height="1">
      {#each edgeGeometry as g, i}
        <g
          class="pinboard-edge"
          class:pinboard-edge-hovered={hoveredEdge === i}
          class:pinboard-edge-dimmed={edgeDimmed(g.edge)}
          role="presentation"
          onpointerenter={() => hoverEdge(i)}
          onpointerleave={unhoverEdge}
        >
          <path
            class="pinboard-edge-hit"
            d={g.d}
          />
          <path
            class="pinboard-edge-line"
            d={g.d}
          />
          <path
            class="pinboard-edge-twist"
            d={g.d}
          />
        </g>
      {/each}
      {#if linking && linkSourceCenter}
        <line
          class="pinboard-edge-rubber"
          x1={linkSourceCenter.x} y1={linkSourceCenter.y}
          x2={linking.x} y2={linking.y}
        />
      {/if}
    </svg>

    {#each cards as card (card.line)}
      <div transition:fade={{ duration: 150 }}>
        <CardView
          {app}
          {card}
          {sourcePath}
          {scale}
          x={displayPositions[card.heading]?.x ?? 0}
          y={displayPositions[card.heading]?.y ?? 0}
          pinned={pinned.has(card.heading)}
          linkActive={linking !== null && linking.source !== card.heading}
          dimmed={cardDimmed(card.heading)}
          onhoverhighlight={({ heading }) => (hoveredCard = heading)}
          onhoverunhighlight={() => (hoveredCard = null)}
          onlinkdrag={handleLinkDrag}
          onlinkdrop={handleLinkDrop}
          onlinkcancel={handleLinkCancel}
          onmovedrag={handleMoveDrag}
          onmovedrop={handleMoveDrop}
          oninspect={oninspect}
          ontogglepin={ontogglepin}
          onremove={onremovecard}
          onheight={handleHeight}
        />
      </div>
    {/each}
  </div>
</div>
