# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## What this is

An Obsidian plugin ("Pinboard") that turns the sections of a markdown document
into cards on a force-directed corkboard. Users don't drag cards to arrange
them — they draw **links** between cards and press `r` to let a WebCola
simulation pull linked cards together. See `README.md` for the user-facing
controls and document format.

## Commands

```bash
pnpm install
pnpm run dev      # esbuild watch mode → main.js (inline sourcemaps)
pnpm run build    # production build → main.js (no sourcemaps)
pnpm run test     # vitest run (one-shot)

pnpm exec vitest                       # watch mode
pnpm exec vitest run src/cluster-pack.test.ts   # single test file
pnpm exec vitest run -t "name of test"          # single test by name
```

Node 22+ is required; `flake.nix` provides `nodejs_22`, `pnpm`, and `esbuild`
via `direnv reload`. There is no separate typecheck/lint script — `tsc` config
in `tsconfig.json` is editor/LSP-facing only; esbuild does the actual bundling.

`main.js` is the build artifact Obsidian loads directly, but it is **gitignored**
— not committed. Run `pnpm run build` to (re)generate it; don't expect source
changes to show up in version control as a `main.js` diff. The empty `.hotreload`
file signals the [Hot Reload](https://github.com/pjeby/hot-reload) plugin; symlink
this repo into a vault's `.obsidian/plugins/` for live reload.

## Architecture

**Two sources of truth.** The markdown `.md` file owns card *content*; a
`<file>.pinboard.json` sidecar owns the *graph* (edges, last-computed
positions, pinned set, hidden set, viewport). Cards are identified by their
heading text — there are no stable IDs, so a rename looks like delete +
create. `reconcileCards` pairs a vanished heading with a new one when their
bodies are identical (and unique), and rewrites the sidecar to follow;
references to vanished cards are kept, not pruned, because autosave can
catch the document mid-edit. This identity-by-heading choice drives most of
the reconciliation logic.

**Layers, outermost to innermost:**

- `src/main.ts` — `PinboardPlugin`. Registers the view, the "Open in Pinboard"
  command/menu item, and vault `rename`/`delete` listeners that keep the
  sidecar in sync. `onunload` deliberately does *not* detach leaves, so
  hot-reload preserves open panes.
- `src/pinboard-view.svelte.ts` — `PinboardView extends ItemView`. The bridge
  between Obsidian and Svelte. Mounts the Svelte app via
  `createClassComponent` (from `svelte/legacy`), persists `filePath` in view
  state, and watches the file for external edits — bumping a `fileVersion`
  prop the Svelte side reacts to. Note the `.svelte.ts` extension: this file
  uses Svelte 5 runes and is compiled by the Svelte plugin.
- `src/components/*.svelte` — Svelte 5 (runes) UI. `PinboardApp.svelte` is the
  orchestrator and holds all state; `Canvas.svelte` renders/pans/zooms the
  board and handles link-dragging; `CardView.svelte` is one card;
  `Inbox.svelte` is the off-board strip; `KeyboardHelp.svelte` is the `?`
  overlay. Keyboard shortcuts are bound at the **window** level (not via DOM
  focus, which proved fragile) and gated on the pinboard's leaf being active —
  see the comment in `PinboardApp.svelte`.
- Pure logic modules (the parts worth unit-testing):
  - `pinboard-store.ts` — sidecar load/save plus pure transforms (`addEdge`,
    `hideCard`, `renameHeading`, `reconcileCards`, …) over immutable
    `PinboardData`. Edges are undirected; `sameEdge` treats `[a,b]==[b,a]`.
  - `card-parser.ts` + `section-utils.ts` — split a document into a grid of
    cards. `---` separates sections; `----` (4+ dashes) starts a new column;
    `---` inside fenced code blocks and YAML frontmatter is ignored.
  - `cola-layout.ts` — wraps WebCola. Runs synchronously to completion;
    converts top-left ↔ centre coordinates; marks pinned cards `fixed`.
  - `cluster-pack.ts` — after layout, union-finds connected components and
    tiles them so clusters don't interleave, then stretches toward the
    window's aspect ratio (spreading only, never overlapping).
  - `keymap.ts` — declarative `"mod+key"` → handler map (`mod` = Cmd/Ctrl).
  - `render-markdown.ts` — card content rendering via Obsidian's
    `MarkdownRenderer`.

**Data flow on relayout:** `PinboardApp` gathers cards (`card-parser`) and
measured card heights → `computeLayout` (`cola-layout`) → `packClusters`
(`cluster-pack`) → animates cards from old to target positions → debounced
save to the sidecar (`SAVE_DEBOUNCE_MS`). All tunable magic numbers live in
`src/constants.ts`.

## Conventions

- **Svelte 5 runes** (`$state`, `$props`, `$effect`, `$state.raw`). `PinboardData`
  is held as `$state.raw` and replaced wholesale via the pure store transforms
  rather than mutated.
- Pure-logic modules keep DOM/Obsidian dependencies out so they're testable;
  tests use `vitest` + `fast-check` (property-based). When adding behaviour to
  the store, parser, layout, or packing, prefer extending those pure modules
  and add property tests alongside (`*.test.ts`).
- This shares its document format with the sibling "Scenes" plugin, so the same
  `.md` can open in either — don't break section-splitting compatibility.
