import type { App } from "obsidian";
import { SIDECAR_EXTENSION } from "./constants";
import type { Edge, PinboardData } from "./types";

export function defaultData(): PinboardData {
  return { edges: [], positions: {}, pinned: [], hidden: [] };
}

/** Are two undirected edges the same pair of headings? */
export function sameEdge(a: Edge, b: Edge): boolean {
  return (a[0] === b[0] && a[1] === b[1]) || (a[0] === b[1] && a[1] === b[0]);
}

/** Add an undirected edge, ignoring self-loops and duplicates. */
export function addEdge(
  data: PinboardData,
  a: string,
  b: string,
): PinboardData {
  if (a === b) return data;
  const edge: Edge = [a, b];
  if (data.edges.some((e) => sameEdge(e, edge))) return data;
  return { ...data, edges: [...data.edges, edge] };
}

export function removeEdge(
  data: PinboardData,
  a: string,
  b: string,
): PinboardData {
  const edge: Edge = [a, b];
  return { ...data, edges: data.edges.filter((e) => !sameEdge(e, edge)) };
}

function toggleMember(list: string[], heading: string): string[] {
  return list.includes(heading)
    ? list.filter((h) => h !== heading)
    : [...list, heading];
}

export function togglePinned(
  data: PinboardData,
  heading: string,
): PinboardData {
  return { ...data, pinned: toggleMember(data.pinned, heading) };
}

/** Pin a card in place (idempotent — a no-op if already pinned). */
export function setPinned(data: PinboardData, heading: string): PinboardData {
  if (data.pinned.includes(heading)) return data;
  return { ...data, pinned: [...data.pinned, heading] };
}

/** Remove a card from the board: add to hidden, drop its edges & pin. */
export function hideCard(data: PinboardData, heading: string): PinboardData {
  return {
    ...data,
    hidden: data.hidden.includes(heading)
      ? data.hidden
      : [...data.hidden, heading],
    pinned: data.pinned.filter((h) => h !== heading),
    edges: data.edges.filter((e) => e[0] !== heading && e[1] !== heading),
  };
}

/** Return a card to the board, optionally seeding its position. */
export function showCard(
  data: PinboardData,
  heading: string,
  position?: { x: number; y: number },
): PinboardData {
  return {
    ...data,
    hidden: data.hidden.filter((h) => h !== heading),
    positions: position
      ? { ...data.positions, [heading]: position }
      : data.positions,
  };
}

/** The minimal card shape `reconcileCards` needs: its heading and body. */
export interface CardIdentity {
  heading: string;
  content: string;
}

function dedupe<T>(xs: T[]): T[] {
  return [...new Set(xs)];
}

/**
 * Rename a card everywhere it appears (positions, pins, hidden, edges).
 *
 * If `newHeading` already has entries — an orphan left behind by a card that
 * vanished earlier — the renamed card's entries win for position, and the two
 * cards' edges are merged, dropping any duplicates or self-loops that creates.
 */
export function renameHeading(
  data: PinboardData,
  oldHeading: string,
  newHeading: string,
): PinboardData {
  if (oldHeading === newHeading) return data;
  const positions = { ...data.positions };
  if (oldHeading in positions) {
    positions[newHeading] = positions[oldHeading];
    delete positions[oldHeading];
  }
  const rename = (h: string) => (h === oldHeading ? newHeading : h);
  const edges: Edge[] = [];
  for (const [a, b] of data.edges) {
    const edge: Edge = [rename(a), rename(b)];
    if (edge[0] === edge[1]) continue;
    if (edges.some((e) => sameEdge(e, edge))) continue;
    edges.push(edge);
  }
  return {
    ...data,
    positions,
    pinned: dedupe(data.pinned.map(rename)),
    hidden: dedupe(data.hidden.map(rename)),
    edges,
  };
}

/**
 * Reconcile the sidecar against a reloaded document, carrying a card's
 * edges, position, pin and hidden state across a heading rename.
 *
 * Cards have no stable ID — identity is the heading text — so a rename looks
 * like one card vanishing and another appearing. We pair them up by body:
 * a removed card and an added card are the same card if their content is
 * byte-identical, and that content is unique among the removed cards and
 * among the added ones (so two empty-bodied cards can't be confused).
 * Matching by content rather than "exactly one gone, one new" means several
 * renames landing in one save are all caught, and a delete plus an unrelated
 * add is never mistaken for a rename.
 *
 * Entries for cards that are no longer in the document are deliberately
 * *kept*, not pruned. A missing card has not necessarily been deleted:
 * Obsidian autosaves mid-edit (an unclosed code fence swallowing every
 * separator below it, a section cut but not yet pasted), and pruning then
 * would silently destroy every link those cards had. Orphaned entries are
 * inert — layout, packing and rendering only consider edges between live
 * cards — and if the heading comes back, so do its links.
 */
export function reconcileCards(
  data: PinboardData,
  oldCards: readonly CardIdentity[],
  newCards: readonly CardIdentity[],
): PinboardData {
  const oldHeadings = new Set(oldCards.map((c) => c.heading));
  const newHeadings = new Set(newCards.map((c) => c.heading));
  const removed = oldCards.filter((c) => !newHeadings.has(c.heading));
  const added = newCards.filter((c) => !oldHeadings.has(c.heading));

  const byContent = (cards: CardIdentity[]) => {
    const groups = new Map<string, CardIdentity[]>();
    for (const c of cards) {
      groups.set(c.content, [...(groups.get(c.content) ?? []), c]);
    }
    return groups;
  };
  const removedByContent = byContent(removed);
  const addedByContent = byContent(added);

  let result = data;
  for (const [content, [from, ...moreFrom]] of removedByContent) {
    const to = addedByContent.get(content);
    if (moreFrom.length > 0 || to?.length !== 1) continue;
    result = renameHeading(result, from.heading, to[0].heading);
  }
  return result;
}

export class PinboardStore {
  constructor(private app: App) {}

  sidecarPath(mdFilePath: string): string {
    return mdFilePath.replace(/\.md$/, SIDECAR_EXTENSION);
  }

  async load(mdFilePath: string): Promise<PinboardData> {
    const path = this.sidecarPath(mdFilePath);
    if (await this.app.vault.adapter.exists(path)) {
      const raw = await this.app.vault.adapter.read(path);
      try {
        const data = JSON.parse(raw) as Partial<PinboardData>;
        return {
          edges: data.edges ?? [],
          positions: data.positions ?? {},
          pinned: data.pinned ?? [],
          hidden: data.hidden ?? [],
          viewport: data.viewport,
        };
      } catch {
        // Corrupted file — fall through to defaults
      }
    }
    return defaultData();
  }

  async save(mdFilePath: string, data: PinboardData): Promise<void> {
    const path = this.sidecarPath(mdFilePath);
    await this.app.vault.adapter.write(path, JSON.stringify(data, null, 2));
  }

  async renameSidecar(oldMdPath: string, newMdPath: string): Promise<void> {
    const oldPath = this.sidecarPath(oldMdPath);
    const newPath = this.sidecarPath(newMdPath);
    if (await this.app.vault.adapter.exists(oldPath)) {
      const content = await this.app.vault.adapter.read(oldPath);
      await this.app.vault.adapter.write(newPath, content);
      await this.app.vault.adapter.remove(oldPath);
    }
  }

  async deleteSidecar(mdFilePath: string): Promise<void> {
    const path = this.sidecarPath(mdFilePath);
    if (await this.app.vault.adapter.exists(path)) {
      await this.app.vault.adapter.remove(path);
    }
  }
}
