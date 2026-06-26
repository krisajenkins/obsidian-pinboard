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

  /** Rename a card key everywhere it appears (positions, pins, hidden, edges). */
  renameHeading(
    data: PinboardData,
    oldHeading: string,
    newHeading: string,
  ): PinboardData {
    const positions = { ...data.positions };
    if (oldHeading in positions) {
      positions[newHeading] = positions[oldHeading];
      delete positions[oldHeading];
    }
    const rename = (h: string) => (h === oldHeading ? newHeading : h);
    return {
      ...data,
      positions,
      pinned: data.pinned.map(rename),
      hidden: data.hidden.map(rename),
      edges: data.edges.map(([a, b]) => [rename(a), rename(b)] as Edge),
    };
  }

  /** Drop any references to cards no longer present in the document. */
  pruneDeleted(data: PinboardData, liveHeadings: string[]): PinboardData {
    const live = new Set(liveHeadings);
    return {
      ...data,
      positions: Object.fromEntries(
        Object.entries(data.positions).filter(([h]) => live.has(h)),
      ),
      pinned: data.pinned.filter((h) => live.has(h)),
      hidden: data.hidden.filter((h) => live.has(h)),
      edges: data.edges.filter(([a, b]) => live.has(a) && live.has(b)),
    };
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
