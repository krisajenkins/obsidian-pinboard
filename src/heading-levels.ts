import type { Card, Edge } from "./types";

/**
 * Map a card's connection count (graph degree) to a markdown heading level.
 *
 * The more wired-up a card is, the more it earns top billing:
 *   5+ connections  → level 1 (a hub)
 *   3-4 connections → level 2
 *   1-2 connections → level 3
 *
 * Orphans (zero connections) also get level 1 — not because they're important,
 * but so they stand out at a glance and don't get lost as quiet level-3s.
 */
export function headingLevelForDegree(degree: number): number {
  if (degree === 0) return 1; // orphan — surface it
  if (degree <= 2) return 3;
  if (degree <= 4) return 2;
  return 1; // hub
}

/** Count the edges touching a given heading (undirected degree). */
export function degreeFor(heading: string, edges: Edge[]): number {
  return edges.filter(([a, b]) => a === heading || b === heading).length;
}

/**
 * Rewrite each card's heading line in `content` to the level its connection
 * count earns. Only the heading lines named by `cards` are touched; everything
 * else (body text, separators, frontmatter) is left byte-for-byte intact, and
 * the heading *text* is preserved so card identity-by-heading is unaffected.
 *
 * Cards whose "heading" is a plain first line (no leading `#`) get explicit
 * ATX markers prepended, making the level visible in the document.
 */
export function applyHeadingLevels(
  content: string,
  cards: Card[],
  edges: Edge[],
): string {
  const lines = content.split("\n");
  // Only count links between cards actually in the document: the sidecar
  // keeps edges to cards that have vanished (see reconcileCards), and those
  // shouldn't make a card look better-connected than the board shows.
  const live = new Set(cards.map((c) => c.heading));
  const liveEdges = edges.filter(([a, b]) => live.has(a) && live.has(b));
  for (const card of cards) {
    if (card.line < 0 || card.line >= lines.length) continue;
    const level = headingLevelForDegree(degreeFor(card.heading, liveEdges));
    lines[card.line] = `${"#".repeat(level)} ${card.heading}`;
  }
  return lines.join("\n");
}
