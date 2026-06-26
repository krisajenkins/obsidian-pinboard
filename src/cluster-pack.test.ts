import { describe, expect, it } from "vitest";
import { packComponents, type Size } from "./cluster-pack";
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
