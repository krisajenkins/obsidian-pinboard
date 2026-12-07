# Pinboard

An Obsidian plugin that turns one markdown document into a board of cards, then
lets you wire them together like red string on a detective's corkboard. You
don't drag cards into place — you draw **links** between them and let a
force-directed simulation pull related ideas together.

Each `---`-separated section of your document becomes a card. Build up the links
between sections and you end up with a physics-arranged map of how the ideas in
that one document relate.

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

The markdown file is the source of truth for card *content*. A `.pinboard.json`
sidecar stores the links, the last-computed positions, which cards are pinned,
which are off the board, and the saved pan/zoom.

---

## How This Differs From Similar Plugins

There are several good plugins in the same neighbourhood, but Pinboard occupies
a gap none of them quite fills. It works on the **sections of a single
document** (not your whole vault's note graph), the relationships are ones **you
draw by hand** as an act of thinking (not pre-existing wikilinks), and the
arrangement is **physics-driven** (not manual placement).

- **Graph-style plugins** (e.g. Juggl, Relations) apply force-directed layouts
  too, but to the wikilink graph *between notes* across your vault. Pinboard is
  scoped to the sections *inside one document*.
- **Canvas-based tools** (e.g. Canvas Mindmap, the various canvas auto-layout
  plugins) give you a freeform board of arbitrary nodes. Pinboard's cards come
  straight from your document's sections and stay in sync with them.
- **Corkboard plugins** let you draw links between cards, but you arrange the
  cards yourself. In Pinboard you draw the string and the simulation does the
  pinning.

In short: *a corkboard where you draw the red string and physics arranges the
cards, scoped to a single document.*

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
| `z` | Zoom to fit all cards |
| `r` | Relayout (force-directed) |
| `?` | Toggle the keyboard shortcuts overlay |

---

## Document Format

- Sections are separated by `---` (horizontal rules); `----` (4+ dashes)
  starts a new column in the initial grid.
- `---` inside fenced code blocks is ignored, and YAML frontmatter is skipped.
- Each section becomes a card; the card heading is the first markdown heading
  (or the first non-empty line if there's no heading).
- Cards are identified by heading text. Renaming a heading in the document
  keeps the card's links, position and pin, as long as its body text is
  unchanged in the same save. A card that disappears from the document keeps
  its links in the sidecar, so they come back if the heading reappears.

---

## Installation

From within Obsidian: **Settings → Community plugins → Browse**, search for
"Pinboard", and install. Then enable it and open any markdown file's
**Open in Pinboard** menu item, or run the **Pinboard: Open for current file**
command.

To install manually, copy `main.js`, `manifest.json`, and `styles.css` from the
[latest release](https://github.com/krisajenkins/obsidian-pinboard/releases)
into `<vault>/.obsidian/plugins/pinboard/`.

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

## Roadmap

- Tests for the remaining pure modules (`cola-layout`, `card-parser`).

---

## License

[MIT](LICENSE) © Kris Jenkins
