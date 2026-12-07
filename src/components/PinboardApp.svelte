<script lang="ts">
  import { Notice, type App, type TFile } from "obsidian";
  import { onMount, onDestroy } from "svelte";
  import { parseCards } from "../card-parser";
  import { applyHeadingLevels } from "../heading-levels";
  import {
    COL_SPACING,
    GRID_COLS,
    NEW_CARD_CASCADE,
    ORIGIN_X,
    ORIGIN_Y,
    ROW_HEIGHT,
    SAVE_DEBOUNCE_MS,
  } from "../constants";
  import {
    PinboardStore,
    addEdge,
    defaultData,
    hideCard,
    reconcileCards,
    removeEdge,
    showCard,
    togglePinned,
  } from "../pinboard-store";
  import type { Card, CardPositions, PinboardData, Position, Viewport } from "../types";
  import Canvas from "./Canvas.svelte";
  import Inbox from "./Inbox.svelte";

  interface Props {
    app: App;
    file: TFile;
    fileVersion?: number;
  }

  let { app, file, fileVersion = 0 }: Props = $props();

  const store = new PinboardStore(app);

  let cardColumns = $state<Card[][]>([]);
  let pinboardData = $state.raw<PinboardData>(defaultData());
  let fitAllTrigger = $state(0);
  let relayoutTrigger = $state(0);
  let viewportCenterFn: (() => Position) | undefined;
  let keydownHandler: ((e: KeyboardEvent) => void) | undefined;

  let rootEl: HTMLElement;
  let relayoutBtn = $state<HTMLButtonElement>();
  let fitBtn = $state<HTMLButtonElement>();
  let writeBtn = $state<HTMLButtonElement>();

  // Keyboard shortcuts are driven from a window-level listener rather than a
  // focused element. Relying on DOM focus was fragile: panning calls
  // preventDefault (suppressing click-to-focus) and jumping to the document
  // moves focus away, so the shortcuts kept going dead. Instead we fire only
  // when this pinboard's leaf is the active one — works regardless of focus, and
  // doesn't interfere with typing in the document (a different active leaf).
  $effect(() => {
    function onWindowKeyDown(e: KeyboardEvent) {
      const active = app.workspace.activeLeaf;
      if (!active || !active.view.containerEl.contains(rootEl)) return;
      keydownHandler?.(e);
    }
    window.addEventListener("keydown", onWindowKeyDown);
    return () => window.removeEventListener("keydown", onWindowKeyDown);
  });

  let allCards = $derived(cardColumns.flat());
  let hiddenSet = $derived(new Set(pinboardData.hidden));
  let visibleCards = $derived(allCards.filter((c) => !hiddenSet.has(c.heading)));
  let inboxCards = $derived(allCards.filter((c) => hiddenSet.has(c.heading)));

  // Headings pinned only for the *next* relayout (via Cmd/Ctrl-drag). They
  // anchor that one pass, then `handlePositionsChange` clears them so the card
  // reverts to its stored pinned state. Not persisted to the sidecar.
  let pendingPins = $state(new Set<string>());
  let pinnedSet = $derived(new Set([...pinboardData.pinned, ...pendingPins]));

  // ----- Loading & sync -----

  onMount(async () => {
    await loadCards();
    let data = await store.load(file.path);
    data = seedMissing(data, visibleCards);
    pinboardData = data;
    fitAllTrigger++;
    save();
  });

  onDestroy(() => {
    if (saveTimer !== undefined) clearTimeout(saveTimer);
  });

  // Re-parse when the markdown file changes externally. Reloads are chained
  // so each one diffs against the cards the previous one produced: two modify
  // events in quick succession would otherwise both snapshot the same "old"
  // cards, and the second would fail to see the first's rename.
  let reloadChain: Promise<void> = Promise.resolve();
  $effect(() => {
    if (fileVersion > 0) {
      reloadChain = reloadChain.then(reloadCards, reloadCards);
    }
  });

  async function loadCards() {
    const content = await app.vault.cachedRead(file);
    cardColumns = parseCards(content);
  }

  async function reloadCards() {
    // Snapshot the pre-reload cards (heading + body), reparse, and carry
    // edges/positions/pins across any renames. Entries for cards that
    // vanished are kept, not pruned — see reconcileCards.
    const oldCards = allCards;
    await loadCards();
    const oldHeadings = new Set(oldCards.map((c) => c.heading));
    const added = allCards
      .map((c) => c.heading)
      .filter((h) => !oldHeadings.has(h));

    const before = pinboardData;
    let data = reconcileCards(before, oldCards, allCards);
    data = placeNewCards(data, added);
    data = seedMissing(data, visibleCards);
    // A modify event fires on every autosave while typing in a card body;
    // only write the sidecar when the graph itself changed.
    if (JSON.stringify(data) === JSON.stringify(before)) return;
    pinboardData = data;
    save();
  }

  /**
   * Drop freshly-added cards at the viewport centre so they appear where the
   * user is looking. Without this they fall through to seedMissing's fixed grid
   * origin, which is usually off-screen once the board has been laid out — so a
   * new section looks like it never showed up until a manual relayout. A
   * rename (handled above) keeps its old position, so those cards already have
   * one and are skipped here.
   */
  function placeNewCards(data: PinboardData, added: string[]): PinboardData {
    const center = viewportCenterFn?.();
    if (!center) return data; // fall back to grid seeding
    const positions: CardPositions = { ...data.positions };
    let i = 0;
    for (const heading of added) {
      if (positions[heading]) continue;
      positions[heading] = {
        x: center.x + i * NEW_CARD_CASCADE,
        y: center.y + i * NEW_CARD_CASCADE,
      };
      i++;
    }
    return { ...data, positions };
  }

  /** Give every on-board card without a stored position a grid slot. */
  function seedMissing(data: PinboardData, cards: Card[]): PinboardData {
    const positions: CardPositions = { ...data.positions };
    let i = 0;
    for (const card of cards) {
      if (positions[card.heading]) continue;
      const col = i % GRID_COLS;
      const row = Math.floor(i / GRID_COLS);
      positions[card.heading] = {
        x: ORIGIN_X + col * COL_SPACING,
        y: ORIGIN_Y + row * ROW_HEIGHT,
      };
      i++;
    }
    return { ...data, positions };
  }

  // ----- Persistence -----

  let saveTimer: number | undefined;
  function save() {
    if (saveTimer !== undefined) clearTimeout(saveTimer);
    saveTimer = window.setTimeout(() => store.save(file.path, pinboardData), SAVE_DEBOUNCE_MS);
  }

  function update(fn: (data: PinboardData) => PinboardData) {
    pinboardData = fn(pinboardData);
    save();
  }

  // ----- Canvas callbacks -----

  function handleAddEdge(detail: { a: string; b: string }) {
    update((d) => addEdge(d, detail.a, detail.b));
  }

  function handleRemoveEdge(detail: { a: string; b: string }) {
    update((d) => removeEdge(d, detail.a, detail.b));
  }

  function handleTogglePin(detail: { heading: string }) {
    const heading = detail.heading;
    // A card pinned only for the pending relayout shows the pin icon as "on";
    // clicking it should release that transient pin rather than flip the stored
    // state on (which would make it permanent — the opposite of the icon).
    if (pendingPins.has(heading) && !pinboardData.pinned.includes(heading)) {
      const next = new Set(pendingPins);
      next.delete(heading);
      pendingPins = next;
      return;
    }
    update((d) => togglePinned(d, heading));
  }

  // Cmd/Ctrl-dragging a card drops it at a fixed spot and pins it for the next
  // relayout only; the pass anchors on it, then it reverts to its stored pinned
  // state (see `pendingPins` / `handlePositionsChange`).
  function handleMoveCard(detail: { heading: string; position: Position }) {
    update((d) => ({
      ...d,
      positions: { ...d.positions, [detail.heading]: detail.position },
    }));
    pendingPins = new Set(pendingPins).add(detail.heading);
  }

  function handleRemoveCard(detail: { heading: string }) {
    update((d) => hideCard(d, detail.heading));
  }

  function handlePositionsChange(positions: CardPositions) {
    update((d) => ({ ...d, positions: { ...d.positions, ...positions } }));
    // A relayout just ran (this fires only from `relayout()`); the pending pins
    // have served as anchors for that pass, so release them now.
    if (pendingPins.size > 0) pendingPins = new Set();
  }

  function handleViewportChange(viewport: Viewport) {
    update((d) => ({ ...d, viewport }));
  }

  async function handleInspect(detail: { heading: string; line: number }) {
    // Reuse a tab that already has this file open rather than spawning a new one
    // on every double-click; only open a fresh tab when it isn't open anywhere.
    const existing = app.workspace
      .getLeavesOfType("markdown")
      .find((leaf) => (leaf.view as { file?: TFile }).file?.path === file.path);
    const leaf = existing ?? app.workspace.getLeaf("tab");
    const eState = { line: detail.line };
    await leaf.openFile(file, { eState });
    app.workspace.revealLeaf(leaf);
    // openFile only applies eState when the file is freshly opened, so on a
    // reused leaf the cursor wouldn't move — scroll it into view explicitly.
    leaf.view.setEphemeralState(eState);
  }

  // ----- Inbox callbacks -----

  function placeCard(heading: string) {
    const center = viewportCenterFn?.();
    update((d) => showCard(d, heading, center ?? undefined));
  }

  function placeAll() {
    update((d) => seedMissing({ ...d, hidden: [] }, allCards));
  }

  function removeAll() {
    update((d) => {
      let next = d;
      for (const card of visibleCards) next = hideCard(next, card.heading);
      return next;
    });
  }

  // ----- Toolbar -----

  function fitAll() {
    fitAllTrigger++;
  }

  function triggerRelayout() {
    relayoutTrigger++;
  }

  // Push each card's connection count back into the document as a heading
  // level: hubs (5+ links) and orphans (0 links) become level 1, 3-4 links
  // level 2, 1-2 links level 3. The heading *text* is left alone, so card
  // identity — and therefore edges, positions, and pins — survives the rewrite.
  async function writeHeadingLevels() {
    let changed = false;
    await app.vault.process(file, (content) => {
      const next = applyHeadingLevels(content, allCards, pinboardData.edges);
      changed = next !== content;
      return next;
    });
    pulse(writeBtn);
    new Notice(
      changed
        ? "Wrote heading levels to document"
        : "Heading levels already match connections",
    );
  }

  // Flash a toolbar button so a relayout/fit has visible "I heard you" feedback.
  // Canvas fires onrelayout/onfitall from the single functions both the buttons
  // and the r/f keyboard shortcuts funnel through, so either path animates. The
  // Web Animations API restarts cleanly on rapid presses where a CSS class would
  // not, and runs a few pulse cycles so the "redoing the layout" beat reads.
  function pulse(btn: HTMLButtonElement | undefined) {
    btn?.animate(
      [
        { transform: "scale(1)", borderColor: "var(--background-modifier-border)", color: "var(--text-muted)" },
        { transform: "scale(1.12)", borderColor: "var(--interactive-accent)", color: "var(--text-normal)", offset: 0.5 },
        { transform: "scale(1)", borderColor: "var(--background-modifier-border)", color: "var(--text-muted)" },
      ],
      { duration: 320, iterations: 2, easing: "ease-in-out" },
    );
  }
</script>

<!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
<div
  class="pinboard-root"
  bind:this={rootEl}
  role="application"
>
  <div class="pinboard-toolbar">
    <button class="pinboard-toolbar-btn" bind:this={writeBtn} onclick={writeHeadingLevels} title="Write heading levels to document — sets each card's heading level from its connection count">➡️📄</button>
    <span class="pinboard-toolbar-spacer"></span>
    <button class="pinboard-toolbar-btn" bind:this={relayoutBtn} onclick={triggerRelayout} title="Relayout (r)">Relayout</button>
    <button class="pinboard-toolbar-btn" bind:this={fitBtn} onclick={fitAll} title="Zoom to fit all cards (z)">Zoom to Fit</button>
  </div>

  <Inbox cards={inboxCards} onplace={placeCard} onplaceall={placeAll} onremoveall={removeAll} />

  {#if allCards.length === 0}
    <div class="pinboard-empty">No cards. Separate sections with <code>---</code> to create cards.</div>
  {:else}
    <Canvas
      {app}
      cards={visibleCards}
      sourcePath={file.path}
      positions={pinboardData.positions}
      edges={pinboardData.edges}
      pinned={pinnedSet}
      viewport={pinboardData.viewport}
      {fitAllTrigger}
      {relayoutTrigger}
      getViewportCenter={(fn) => (viewportCenterFn = fn)}
      getKeydownHandler={(fn) => (keydownHandler = fn)}
      onaddedge={handleAddEdge}
      onremoveedge={handleRemoveEdge}
      onmovecard={handleMoveCard}
      ontogglepin={handleTogglePin}
      onremovecard={handleRemoveCard}
      oninspect={handleInspect}
      onpositionschange={handlePositionsChange}
      onviewportchange={handleViewportChange}
      onrelayout={() => pulse(relayoutBtn)}
      onfitall={() => pulse(fitBtn)}
    />
  {/if}
</div>
