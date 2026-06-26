import type { Viewport } from "./types";

/** An axis-aligned rectangle in board coordinates. */
export interface Box {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
}

/** A positioned, sized card (board coordinates, top-left origin). */
export interface SizedCard {
  x: number;
  y: number;
  w: number;
  h: number;
}

/**
 * The bounding box of a set of cards, or `null` if there are none. The box is
 * tight — it does not include any fit padding.
 */
export function cardsBoundingBox(cards: SizedCard[]): Box | null {
  let minX = Infinity,
    minY = Infinity,
    maxX = -Infinity,
    maxY = -Infinity;
  for (const c of cards) {
    minX = Math.min(minX, c.x);
    minY = Math.min(minY, c.y);
    maxX = Math.max(maxX, c.x + c.w);
    maxY = Math.max(maxY, c.y + c.h);
  }
  if (minX === Infinity) return null;
  return { minX, minY, maxX, maxY };
}

export interface FitOptions {
  viewportWidth: number;
  viewportHeight: number;
  /** Empty margin (board units) left around the card box on every side. */
  padding: number;
  /** Hard zoom-out floor. The natural fit scale is never reduced below this. */
  minScale: number;
  /** Hard zoom-in ceiling, so a single small card isn't blown up. */
  maxScale: number;
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

/**
 * Compute the viewport transform that fits `box` (plus `padding`) centred in
 * the viewport.
 *
 * The scale is clamped to `[minScale, maxScale]`. The crucial point for "Fit"
 * is that `minScale` must be small enough to actually contain the content:
 * clamping the scale *up* (so the content is drawn larger than the viewport)
 * makes the box overflow symmetrically, hiding the top of the cluster and the
 * bottom stray card at the same time. Callers should pass a fit-specific floor
 * (well below the interactive zoom-out limit), not the general MIN_SCALE.
 */
export function computeFitView(box: Box, opts: FitOptions): Viewport {
  const {
    viewportWidth: vw,
    viewportHeight: vh,
    padding,
    minScale,
    maxScale,
  } = opts;
  const boxWidth = box.maxX - box.minX + padding * 2;
  const boxHeight = box.maxY - box.minY + padding * 2;
  const scale = clamp(
    Math.min(vw / boxWidth, vh / boxHeight),
    minScale,
    maxScale,
  );
  return {
    scale,
    offsetX: (vw - boxWidth * scale) / 2 - (box.minX - padding) * scale,
    offsetY: (vh - boxHeight * scale) / 2 - (box.minY - padding) * scale,
  };
}
