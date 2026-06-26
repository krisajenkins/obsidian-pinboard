import { describe, expect, it } from "vitest";
import fc from "fast-check";
import {
  cardsBoundingBox,
  computeFitView,
  type FitOptions,
  type SizedCard,
} from "./fit-view";
import { FIT_MIN_SCALE, FIT_PADDING, MAX_SCALE, MIN_SCALE } from "./constants";

/** Map a board point through a fit view into screen (viewport) coordinates. */
function toScreen(
  view: { scale: number; offsetX: number; offsetY: number },
  x: number,
  y: number,
) {
  return { x: x * view.scale + view.offsetX, y: y * view.scale + view.offsetY };
}

/** True when every card's screen rectangle lies within [0,vw]×[0,vh]. */
function allCardsVisible(
  cards: SizedCard[],
  view: ReturnType<typeof computeFitView>,
  vw: number,
  vh: number,
) {
  const EPS = 1e-6;
  for (const c of cards) {
    const tl = toScreen(view, c.x, c.y);
    const br = toScreen(view, c.x + c.w, c.y + c.h);
    if (tl.x < -EPS || tl.y < -EPS || br.x > vw + EPS || br.y > vh + EPS)
      return false;
  }
  return true;
}

const FIT: Omit<FitOptions, "viewportWidth" | "viewportHeight"> = {
  padding: FIT_PADDING,
  minScale: FIT_MIN_SCALE,
  maxScale: MAX_SCALE,
};

describe("cardsBoundingBox", () => {
  it("returns null for no cards", () => {
    expect(cardsBoundingBox([])).toBeNull();
  });

  it("spans from the top-left of the leftmost card to the bottom-right of the furthest", () => {
    const box = cardsBoundingBox([
      { x: 0, y: 0, w: 320, h: 150 },
      { x: 500, y: 900, w: 320, h: 150 },
    ]);
    expect(box).toEqual({ minX: 0, minY: 0, maxX: 820, maxY: 1050 });
  });
});

describe("computeFitView", () => {
  it("centres a single card in the viewport", () => {
    const vw = 1000,
      vh = 800;
    const cards: SizedCard[] = [{ x: 100, y: 100, w: 320, h: 150 }];
    const view = computeFitView(cardsBoundingBox(cards)!, {
      ...FIT,
      viewportWidth: vw,
      viewportHeight: vh,
    });

    // Box centre maps to viewport centre.
    const centre = toScreen(view, 100 + 160, 100 + 75);
    expect(centre.x).toBeCloseTo(vw / 2, 6);
    expect(centre.y).toBeCloseTo(vh / 2, 6);
    expect(allCardsVisible(cards, view, vw, vh)).toBe(true);
  });

  // The reported bug: a stray card far below the cluster. Fitting everything
  // needs a scale below the interactive MIN_SCALE, so clamping up to MIN_SCALE
  // overflows the viewport — hiding the cluster top and the stray card at once.
  it("keeps a far stray card AND the cluster on screen (regression)", () => {
    const vw = 1200,
      vh = 800;
    const cards: SizedCard[] = [
      { x: 0, y: 0, w: 320, h: 150 },
      { x: 200, y: 200, w: 320, h: 150 },
      // ~9000px below the cluster: natural fit scale ≈ 0.085, below MIN_SCALE.
      { x: 100, y: 9000, w: 320, h: 150 },
    ];
    const box = cardsBoundingBox(cards)!;

    const fitView = computeFitView(box, {
      ...FIT,
      viewportWidth: vw,
      viewportHeight: vh,
    });
    expect(fitView.scale).toBeLessThan(MIN_SCALE);
    expect(allCardsVisible(cards, fitView, vw, vh)).toBe(true);

    // Prove the old behaviour (clamping to MIN_SCALE) really did clip content,
    // so this test fails if anyone reinstates that floor.
    const clampedToMin = computeFitView(box, {
      ...FIT,
      minScale: MIN_SCALE,
      viewportWidth: vw,
      viewportHeight: vh,
    });
    expect(allCardsVisible(cards, clampedToMin, vw, vh)).toBe(false);
  });

  it("does not zoom a tiny board past maxScale", () => {
    const vw = 2000,
      vh = 2000;
    const cards: SizedCard[] = [{ x: 0, y: 0, w: 10, h: 10 }];
    const view = computeFitView(cardsBoundingBox(cards)!, {
      ...FIT,
      viewportWidth: vw,
      viewportHeight: vh,
    });
    expect(view.scale).toBe(MAX_SCALE);
    expect(allCardsVisible(cards, view, vw, vh)).toBe(true);
  });

  it("fits every card whenever the natural scale isn't clamped", () => {
    const card = fc.record({
      x: fc.integer({ min: -20000, max: 20000 }),
      y: fc.integer({ min: -20000, max: 20000 }),
      w: fc.integer({ min: 20, max: 600 }),
      h: fc.integer({ min: 20, max: 600 }),
    });
    fc.assert(
      fc.property(
        fc.array(card, { minLength: 1, maxLength: 30 }),
        fc.integer({ min: 200, max: 3000 }),
        fc.integer({ min: 200, max: 3000 }),
        (cards, vw, vh) => {
          const box = cardsBoundingBox(cards)!;
          const view = computeFitView(box, {
            ...FIT,
            viewportWidth: vw,
            viewportHeight: vh,
          });
          // A clamped scale can overflow on purpose: the MAX_SCALE ceiling
          // stops a tiny board being blown up, and the FIT_MIN_SCALE floor
          // stops a kilometres-wide board zooming to nothing. Between the two,
          // fit must genuinely contain every card.
          if (view.scale >= MAX_SCALE || view.scale <= FIT_MIN_SCALE)
            return true;
          expect(allCardsVisible(cards, view, vw, vh)).toBe(true);
        },
      ),
    );
  });
});
