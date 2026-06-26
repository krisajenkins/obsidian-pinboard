import * as cola from "webcola";
import {
  CARD_HEIGHT,
  CARD_WIDTH,
  LAYOUT_ITERATIONS,
  LINK_DISTANCE,
  NODE_MARGIN,
} from "./constants";
import type { Card, CardPositions, Edge, Position } from "./types";

interface ColaNode {
  x: number;
  y: number;
  width: number;
  height: number;
  fixed: number;
}

/**
 * Run a synchronous WebCola force-directed layout over the cards and edges
 * and return new top-left positions for every card.
 *
 * WebCola works in node *centre* coordinates with collision boxes, so we
 * convert each card's stored top-left position to a centre on the way in and
 * back to a top-left on the way out. Pinned cards are marked `fixed` so the
 * solver leaves them where they are.
 *
 * The layout runs to completion in `LAYOUT_ITERATIONS` passes; the caller is
 * responsible for animating cards from their old positions to these targets.
 */
export function computeLayout(
  cards: Card[],
  heights: Record<string, number>,
  edges: Edge[],
  positions: CardPositions,
  pinned: Set<string>,
): CardPositions {
  if (cards.length === 0) return {};

  const index = new Map<string, number>();
  cards.forEach((c, i) => index.set(c.heading, i));

  const dims = cards.map((c) => ({
    w: CARD_WIDTH + NODE_MARGIN,
    h: (heights[c.heading] ?? CARD_HEIGHT) + NODE_MARGIN,
  }));

  const nodes: ColaNode[] = cards.map((c, i) => {
    const p = positions[c.heading] ?? { x: 0, y: 0 };
    return {
      x: p.x + dims[i].w / 2,
      y: p.y + dims[i].h / 2,
      width: dims[i].w,
      height: dims[i].h,
      fixed: pinned.has(c.heading) ? 1 : 0,
    };
  });

  const links = edges
    .filter(([a, b]) => index.has(a) && index.has(b))
    .map(([a, b]) => ({
      source: index.get(a) as number,
      target: index.get(b) as number,
    }));

  const layout = new cola.Layout()
    .nodes(nodes as cola.InputNode[])
    .links(links)
    .avoidOverlaps(true)
    .handleDisconnected(true)
    .linkDistance(LINK_DISTANCE)
    .convergenceThreshold(0.01);

  // keepRunning=false → run the given iterations synchronously and stop.
  // centerGraph=false → don't re-centre on the origin, so `fixed` (pinned)
  // nodes stay where they are and unpinned neighbours arrange around them.
  layout.start(
    LAYOUT_ITERATIONS,
    LAYOUT_ITERATIONS,
    LAYOUT_ITERATIONS,
    0,
    false,
    false,
  );

  const result: CardPositions = {};
  cards.forEach((c, i) => {
    if (pinned.has(c.heading) && positions[c.heading]) {
      // Belt-and-braces: never move a pinned card.
      result[c.heading] = positions[c.heading];
      return;
    }
    const n = nodes[i];
    result[c.heading] = {
      x: n.x - dims[i].w / 2,
      y: n.y - dims[i].h / 2,
    } as Position;
  });
  return result;
}
