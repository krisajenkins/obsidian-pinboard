import type { CardPositions, Edge } from "./types";

export interface Size {
  w: number;
  h: number;
}

interface Component {
  headings: string[];
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
}

/** Union-find: group headings into connected components by their edges. */
function connectedComponents(headings: string[], edges: Edge[]): string[][] {
  const parent = new Map<string, string>();
  for (const h of headings) parent.set(h, h);

  function find(h: string): string {
    let root = h;
    while (parent.get(root) !== root) root = parent.get(root) as string;
    // path compression
    let cur = h;
    while (parent.get(cur) !== root) {
      const next = parent.get(cur) as string;
      parent.set(cur, root);
      cur = next;
    }
    return root;
  }

  const present = new Set(headings);
  for (const [a, b] of edges) {
    if (!present.has(a) || !present.has(b)) continue;
    parent.set(find(a), find(b));
  }

  const groups = new Map<string, string[]>();
  for (const h of headings) {
    const root = find(h);
    const list = groups.get(root);
    if (list) list.push(h);
    else groups.set(root, [h]);
  }
  return [...groups.values()];
}

/**
 * Keep each connected component's internal layout, but tile the components
 * into a shelf packing with a generous gutter so separate clusters never
 * interleave. The shelf width is chosen to make the overall result roughly
 * match `targetAspect` (the window's width/height).
 *
 * Returns new top-left positions for every heading. Components keep their
 * shape; only their offset changes.
 */
export function packComponents(
  headings: string[],
  positions: CardPositions,
  sizes: Record<string, Size>,
  edges: Edge[],
  targetAspect: number,
  gutter: number,
): CardPositions {
  const components: Component[] = [];
  for (const group of connectedComponents(headings, edges)) {
    let minX = Infinity,
      minY = Infinity,
      maxX = -Infinity,
      maxY = -Infinity;
    for (const h of group) {
      const p = positions[h];
      const s = sizes[h];
      if (!p || !s) continue;
      minX = Math.min(minX, p.x);
      minY = Math.min(minY, p.y);
      maxX = Math.max(maxX, p.x + s.w);
      maxY = Math.max(maxY, p.y + s.h);
    }
    if (minX === Infinity) continue;
    components.push({ headings: group, minX, minY, maxX, maxY });
  }

  if (components.length <= 1) return { ...positions };

  // Tallest first packs more tightly into shelves.
  components.sort((a, b) => b.maxY - b.minY - (a.maxY - a.minY));

  const widthOf = (c: Component) => c.maxX - c.minX;
  const heightOf = (c: Component) => c.maxY - c.minY;

  const sumArea = components.reduce(
    (acc, c) => acc + widthOf(c) * heightOf(c),
    0,
  );
  const maxCompWidth = Math.max(...components.map(widthOf));
  // Row width that yields ~targetAspect once shelves wrap.
  const shelfWidth = Math.max(
    maxCompWidth,
    Math.sqrt(sumArea * Math.max(targetAspect, 0.1)),
  );

  const out: CardPositions = { ...positions };
  let cursorX = 0;
  let cursorY = 0;
  let rowHeight = 0;

  for (const c of components) {
    const cw = widthOf(c);
    const ch = heightOf(c);
    if (cursorX > 0 && cursorX + cw > shelfWidth) {
      cursorX = 0;
      cursorY += rowHeight + gutter;
      rowHeight = 0;
    }
    const dx = cursorX - c.minX;
    const dy = cursorY - c.minY;
    for (const h of c.headings) {
      const p = positions[h];
      if (!p) continue;
      out[h] = { x: p.x + dx, y: p.y + dy };
    }
    cursorX += cw + gutter;
    rowHeight = Math.max(rowHeight, ch);
  }

  return out;
}

function boundingBox(
  headings: string[],
  positions: CardPositions,
  sizes: Record<string, Size>,
) {
  let minX = Infinity,
    minY = Infinity,
    maxX = -Infinity,
    maxY = -Infinity;
  for (const h of headings) {
    const p = positions[h];
    const s = sizes[h];
    if (!p || !s) continue;
    minX = Math.min(minX, p.x);
    minY = Math.min(minY, p.y);
    maxX = Math.max(maxX, p.x + s.w);
    maxY = Math.max(maxY, p.y + s.h);
  }
  return minX === Infinity ? null : { minX, minY, maxX, maxY };
}

/**
 * Stretch the whole layout along its deficient axis so its overall shape moves
 * toward `targetAspect` (the window's width/height). Card *centres* are scaled
 * about the bounding-box centre; sizes are untouched and the factor is always
 * >= 1, so cards only ever move further apart and no overlaps can appear.
 *
 * The factor is capped at `maxStretch` and damped by `damp` (0..1) so the
 * result is nudged toward the window shape rather than violently distorted.
 */
export function stretchToAspect(
  headings: string[],
  positions: CardPositions,
  sizes: Record<string, Size>,
  targetAspect: number,
  maxStretch: number,
  damp: number,
): CardPositions {
  const box = boundingBox(headings, positions, sizes);
  if (!box) return { ...positions };
  const bw = box.maxX - box.minX;
  const bh = box.maxY - box.minY;
  if (bw <= 0 || bh <= 0 || targetAspect <= 0) return { ...positions };

  const bcx = (box.minX + box.maxX) / 2;
  const bcy = (box.minY + box.maxY) / 2;
  const graphAspect = bw / bh;
  const dampen = (f: number) => 1 + (Math.min(f, maxStretch) - 1) * damp;

  let sx = 1,
    sy = 1;
  if (graphAspect < targetAspect) {
    sx = dampen(targetAspect / graphAspect);
  } else if (graphAspect > targetAspect) {
    sy = dampen(graphAspect / targetAspect);
  }

  const out: CardPositions = { ...positions };
  for (const h of headings) {
    const p = positions[h];
    const s = sizes[h];
    if (!p || !s) continue;
    const newCentreX = bcx + (p.x + s.w / 2 - bcx) * sx;
    const newCentreY = bcy + (p.y + s.h / 2 - bcy) * sy;
    out[h] = { x: newCentreX - s.w / 2, y: newCentreY - s.h / 2 };
  }
  return out;
}
