# Pinboard

An Obsidian plugin that turns markdown sections into cards on a force-directed
pinboard. You don't arrange the cards by hand — you draw **links** between them
(like red string on a detective's corkboard) and let the layout pull related
ideas together.

It shares the document format of the sibling **Scenes** plugin, so the same
`.md` file can be opened in either, but it keeps its own `.pinboard.json` sidecar
and a completely different interaction model.

---

## How It Works

Write a markdown document and separate sections with `---`. Open it in Pinboard.
Every section becomes a card, and all cards start on the board.

A plain drag doesn't move a card — it draws a link. Instead:

- **Drag *from* a card and drop on another** to connect them with a link.
- Press **`r`** to relayout — linked cards are pulled together by a
  force-directed (WebCola) simulation; unlinked cards drift apart.
- **Hover a link** to reveal an **✕** at its midpoint; click it to delete the
  link.
- **Pin** a card (📌, top-left) to lock it in place — relayout arranges
  everything else around it.
- **`Cmd`/`Ctrl`-drag a card** to place it exactly where you want; it stays put
  and is anchored for the next relayout, then rejoins the free-flowing layout.
- **Remove** a card from the board (−, top-right); it drops into the "Off
  board" strip and can be clicked to add it back.
- **Write to doc** stamps each card's connection count back into the markdown as
  a heading level: hubs (5+ links) and orphans (0 links) become `#`, 3–4 links
  `##`, and 1–2 links `###`. Orphans are promoted so they stand out at a glance.

Build up the links section by section and you end up with a force-directed
mind-map of how all your ideas relate.

The markdown file is the source of truth for card *content*. The
`.pinboard.json` sidecar stores the links, the last-computed positions, which
cards are pinned, which are off the board, and the saved pan/zoom.

---

## Controls

| Input | Action |
| --- | --- |
| Drag from a card → another card | Create a link |
| `Cmd`/`Ctrl` + drag a card | Move it; anchors it for the next relayout |
| Hover a link, click ✕ | Delete the link |
| 📌 (top-left of card) | Pin / unpin in place |
| − (top-right of card) | Remove card from the board |
| Double-click a card | Jump to that section in the document |
| ➡️📄 (top-left of toolbar) | Write to doc: set each card's heading level from its link count |
| Drag the background | Pan |
| Scroll | Pan |
| `Cmd`/`Ctrl` + scroll | Zoom |
| Arrow keys | Pan |
| `f` | Fit all cards to the window |
| `r` | Relayout (force-directed) |
| `?` | Toggle the keyboard shortcuts overlay |

---

## Document Format

Identical to Scenes:

- Sections are separated by `---` (horizontal rules); `----` (4+ dashes)
  starts a new column in the initial grid.
- `---` inside fenced code blocks is ignored, and YAML frontmatter is skipped.
- Each section becomes a card; the card heading is the first markdown heading
  (or the first non-empty line if there's no heading).
- Cards are identified by heading text — renaming a heading is treated as
  delete + create, and links/positions for the old heading are pruned.

---

## Development

Requires Node.js 22+ (a Nix flake is provided).

```bash
pnpm install
pnpm run dev     # watch mode
pnpm run build   # production build → main.js
pnpm run test    # run tests
```

Symlink the repo into a vault's plugin directory and install the
[Hot Reload](https://github.com/pjeby/hot-reload) plugin for live reloading.

---

## Status

First pass. Known future work:

- "Export to Scenes" — write the current layout into a `.scenes.json` tableau.
- Tests for the remaining pure modules (`cola-layout`, `card-parser`).

---

## License

[MIT](LICENSE) © Kris Jenkins
