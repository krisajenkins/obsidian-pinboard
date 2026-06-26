import { describe, expect, it } from "vitest";
import { packComponents, stretchToAspect, type Size } from "./cluster-pack";
import type { CardPositions, Edge } from "./types";

const SIZE: Size = { w: 320, h: 150 };

function sizesFor(headings: string[]): Record<string, Size> {
  return Object.fromEntries(headings.map((h) => [h, SIZE]));
}

function bbox(headings: string[], positions: CardPositions) {
  let minX = Infinity,
    minY = Infinity,
    maxX = -Infinity,
    maxY = -Infinity;
  for (const h of headings) {
    const p = positions[h];
    minX = Math.min(minX, p.x);
    minY = Math.min(minY, p.y);
    maxX = Math.max(maxX, p.x + SIZE.w);
    maxY = Math.max(maxY, p.y + SIZE.h);
  }
  return { minX, minY, maxX, maxY };
}

function overlaps(
  a: ReturnType<typeof bbox>,
  b: ReturnType<typeof bbox>,
  slack = 0,
): boolean {
  return (
    a.minX < b.maxX - slack &&
    a.maxX > b.minX + slack &&
    a.minY < b.maxY - slack &&
    a.maxY > b.minY + slack
  );
}

describe("packComponents", () => {
  it("separates two clusters that start interleaved", () => {
    // Cluster A: a1-a2, Cluster B: b1-b2, spatially interleaved on the x axis.
    const headings = ["a1", "a2", "b1", "b2"];
    const positions: CardPositions = {
      a1: { x: 0, y: 0 },
      a2: { x: 700, y: 0 },
      b1: { x: 350, y: 40 },
      b2: { x: 1050, y: 40 },
    };
    const edges: Edge[] = [
      ["a1", "a2"],
      ["b1", "b2"],
    ];

    const out = packComponents(
      headings,
      positions,
      sizesFor(headings),
      edges,
      1.6,
      160,
    );

    const a = bbox(["a1", "a2"], out);
    const b = bbox(["b1", "b2"], out);
    expect(overlaps(a, b)).toBe(false);
  });

  it("keeps a single connected component unchanged", () => {
    const headings = ["x", "y", "z"];
    const positions: CardPositions = {
      x: { x: 0, y: 0 },
      y: { x: 400, y: 0 },
      z: { x: 200, y: 300 },
    };
    const edges: Edge[] = [
      ["x", "y"],
      ["y", "z"],
    ];

    const out = packComponents(
      headings,
      positions,
      sizesFor(headings),
      edges,
      1.6,
      160,
    );
    expect(out).toEqual(positions);
  });

  it("separates singletons (no edges) from each other", () => {
    const headings = ["p", "q", "r", "s"];
    // all stacked on top of each other
    const positions: CardPositions = {
      p: { x: 0, y: 0 },
      q: { x: 10, y: 10 },
      r: { x: 20, y: 20 },
      s: { x: 30, y: 30 },
    };
    const out = packComponents(
      headings,
      positions,
      sizesFor(headings),
      [],
      1.6,
      160,
    );

    // No two singleton cards may overlap after packing.
    for (let i = 0; i < headings.length; i++) {
      for (let j = i + 1; j < headings.length; j++) {
        const a = bbox([headings[i]], out);
        const b = bbox([headings[j]], out);
        expect(overlaps(a, b)).toBe(false);
      }
    }
  });

  it("respects the gutter between clusters in a row", () => {
    const headings = ["a1", "a2", "b1", "b2"];
    const positions: CardPositions = {
      a1: { x: 0, y: 0 },
      a2: { x: 700, y: 0 },
      b1: { x: 350, y: 0 },
      b2: { x: 1050, y: 0 },
    };
    const edges: Edge[] = [
      ["a1", "a2"],
      ["b1", "b2"],
    ];
    const gutter = 160;
    const out = packComponents(
      headings,
      positions,
      sizesFor(headings),
      edges,
      4,
      gutter,
    );

    const a = bbox(["a1", "a2"], out);
    const b = bbox(["b1", "b2"], out);
    // The clusters must be separated by at least `gutter` on whichever axis
    // pulls them apart (same shelf → horizontal, wrapped shelf → vertical).
    const horizGap = Math.max(b.minX - a.maxX, a.minX - b.maxX);
    const vertGap = Math.max(b.minY - a.maxY, a.minY - b.maxY);
    expect(Math.max(horizGap, vertGap)).toBeGreaterThanOrEqual(gutter - 0.001);
  });
});

describe("stretchToAspect", () => {
  const headings = ["a", "b", "c", "d"];
  // A portrait layout: 600 wide, 1200 tall (aspect 0.5).
  const portrait: CardPositions = {
    a: { x: 0, y: 0 },
    b: { x: 280, y: 0 },
    c: { x: 0, y: 1050 },
    d: { x: 280, y: 1050 },
  };
  const sizes = sizesFor(headings);

  function aspectOf(positions: CardPositions): number {
    const b = bbox(headings, positions);
    return (b.maxX - b.minX) / (b.maxY - b.minY);
  }

  it("widens a portrait layout toward a landscape target", () => {
    const before = aspectOf(portrait);
    const out = stretchToAspect(headings, portrait, sizes, 1.7, 2.2, 0.85);
    const after = aspectOf(out);
    expect(before).toBeLessThan(1);
    expect(after).toBeGreaterThan(before);
    expect(after).toBeLessThanOrEqual(1.7 + 1e-9); // never overshoots the target
  });

  it("only stretches (cards never move closer together)", () => {
    const out = stretchToAspect(headings, portrait, sizes, 1.7, 2.2, 0.85);
    // a and b are on the same row; stretching X must not reduce their gap.
    const gapBefore = portrait.b.x - portrait.a.x;
    const gapAfter = out.b.x - out.a.x;
    expect(gapAfter).toBeGreaterThanOrEqual(gapBefore);
  });

  it("preserves the bounding-box centre", () => {
    const before = bbox(headings, portrait);
    const out = stretchToAspect(headings, portrait, sizes, 1.7, 2.2, 0.85);
    const after = bbox(headings, out);
    expect((after.minX + after.maxX) / 2).toBeCloseTo(
      (before.minX + before.maxX) / 2,
      6,
    );
    expect((after.minY + after.maxY) / 2).toBeCloseTo(
      (before.minY + before.maxY) / 2,
      6,
    );
  });

  it("respects the stretch cap", () => {
    // target aspect wildly larger than the cap allows
    const out = stretchToAspect(headings, portrait, sizes, 100, 2.2, 1);
    const b = bbox(headings, portrait);
    const widthBefore = b.maxX - b.minX;
    const a = bbox(headings, out);
    const widthAfter = a.maxX - a.minX;
    // Width can grow by at most (maxStretch) of the centre-spread; comfortably
    // under 2.2x of the original width.
    expect(widthAfter).toBeLessThanOrEqual(widthBefore * 2.2 + 1e-6);
  });

  it("leaves an already-landscape layout near-untouched on the wide axis", () => {
    const landscape: CardPositions = {
      a: { x: 0, y: 0 },
      b: { x: 1200, y: 0 },
      c: { x: 0, y: 200 },
      d: { x: 1200, y: 200 },
    };
    const out = stretchToAspect(headings, landscape, sizes, 1.7, 2.2, 0.85);
    // graph is wider than target → x is not stretched
    expect(out.a.x).toBeCloseTo(landscape.a.x, 6);
    expect(out.b.x).toBeCloseTo(landscape.b.x, 6);
  });
});
