import fc from "fast-check";
import { describe, expect, it } from "vitest";
import {
  addEdge,
  defaultData,
  hideCard,
  reconcileCards,
  removeEdge,
  renameHeading,
  sameEdge,
  setPinned,
  showCard,
  togglePinned,
} from "./pinboard-store";
import type { PinboardData } from "./types";

function data(overrides: Partial<PinboardData> = {}): PinboardData {
  return { ...defaultData(), ...overrides };
}

describe("sameEdge", () => {
  it("treats edges as unordered", () => {
    expect(sameEdge(["a", "b"], ["a", "b"])).toBe(true);
    expect(sameEdge(["a", "b"], ["b", "a"])).toBe(true);
    expect(sameEdge(["a", "b"], ["a", "c"])).toBe(false);
  });
});

describe("addEdge", () => {
  it("adds a new edge", () => {
    const out = addEdge(data(), "a", "b");
    expect(out.edges).toEqual([["a", "b"]]);
  });

  it("ignores self-loops", () => {
    const out = addEdge(data(), "a", "a");
    expect(out.edges).toEqual([]);
  });

  it("ignores duplicates regardless of order", () => {
    let out = addEdge(data(), "a", "b");
    out = addEdge(out, "a", "b");
    out = addEdge(out, "b", "a");
    expect(out.edges).toEqual([["a", "b"]]);
  });
});

describe("removeEdge", () => {
  it("removes an edge regardless of order", () => {
    const start = data({
      edges: [
        ["a", "b"],
        ["c", "d"],
      ],
    });
    const out = removeEdge(start, "b", "a");
    expect(out.edges).toEqual([["c", "d"]]);
  });

  it("is a no-op when the edge is absent", () => {
    const start = data({ edges: [["a", "b"]] });
    const out = removeEdge(start, "x", "y");
    expect(out.edges).toEqual([["a", "b"]]);
  });
});

describe("togglePinned", () => {
  it("pins then unpins", () => {
    let out = togglePinned(data(), "a");
    expect(out.pinned).toEqual(["a"]);
    out = togglePinned(out, "a");
    expect(out.pinned).toEqual([]);
  });
});

describe("setPinned", () => {
  it("pins an unpinned card", () => {
    const out = setPinned(data(), "a");
    expect(out.pinned).toEqual(["a"]);
  });

  it("is an idempotent no-op when already pinned", () => {
    const start = data({ pinned: ["a"] });
    const out = setPinned(start, "a");
    expect(out.pinned).toEqual(["a"]);
    expect(out).toBe(start);
  });
});

describe("hideCard", () => {
  it("hides the card and drops its pin and edges", () => {
    const start = data({
      edges: [
        ["a", "b"],
        ["b", "c"],
      ],
      pinned: ["b"],
      positions: { b: { x: 1, y: 2 } },
    });
    const out = hideCard(start, "b");
    expect(out.hidden).toContain("b");
    expect(out.pinned).toEqual([]);
    expect(out.edges).toEqual([]); // both edges touched b
    // position is retained so re-adding restores where it was
    expect(out.positions.b).toEqual({ x: 1, y: 2 });
  });

  it("does not duplicate an already-hidden card", () => {
    const start = data({ hidden: ["b"] });
    const out = hideCard(start, "b");
    expect(out.hidden).toEqual(["b"]);
  });
});

describe("showCard", () => {
  it("unhides and seeds a position", () => {
    const start = data({ hidden: ["b"] });
    const out = showCard(start, "b", { x: 5, y: 6 });
    expect(out.hidden).toEqual([]);
    expect(out.positions.b).toEqual({ x: 5, y: 6 });
  });

  it("keeps the existing position when none is supplied", () => {
    const start = data({ hidden: ["b"], positions: { b: { x: 9, y: 9 } } });
    const out = showCard(start, "b");
    expect(out.positions.b).toEqual({ x: 9, y: 9 });
  });
});

describe("renameHeading", () => {
  it("rewrites the heading everywhere it appears", () => {
    const start = data({
      edges: [
        ["old", "x"],
        ["y", "old"],
      ],
      pinned: ["old"],
      hidden: ["z"],
      positions: { old: { x: 1, y: 2 }, x: { x: 0, y: 0 } },
    });
    const out = renameHeading(start, "old", "new");
    expect(out.positions.new).toEqual({ x: 1, y: 2 });
    expect(out.positions.old).toBeUndefined();
    expect(out.pinned).toEqual(["new"]);
    expect(out.edges).toEqual([
      ["new", "x"],
      ["y", "new"],
    ]);
  });

  it("merges onto an orphaned heading without duplicates or self-loops", () => {
    const start = data({
      edges: [
        ["old", "x"],
        ["new", "x"],
        ["old", "new"],
        ["new", "y"],
      ],
      pinned: ["old", "new"],
      positions: { old: { x: 1, y: 1 }, new: { x: 9, y: 9 } },
    });
    const out = renameHeading(start, "old", "new");
    expect(out.edges).toEqual([
      ["new", "x"],
      ["new", "y"],
    ]);
    expect(out.pinned).toEqual(["new"]);
    expect(out.positions).toEqual({ new: { x: 1, y: 1 } });
  });

  it("is the identity when the heading is unchanged", () => {
    const start = data({ edges: [["a", "b"]] });
    expect(renameHeading(start, "a", "a")).toBe(start);
  });
});

describe("reconcileCards", () => {
  const card = (heading: string, content = `body of ${heading}`) => ({
    heading,
    content,
  });

  it("carries edges, position, pin and hidden state across a rename", () => {
    const start = data({
      edges: [["A", "B"]],
      positions: { A: { x: 1, y: 2 }, B: { x: 3, y: 4 } },
      pinned: ["A"],
      hidden: ["A"],
    });
    const out = reconcileCards(
      start,
      [card("A", "same body"), card("B")],
      [card("A2", "same body"), card("B")],
    );
    expect(out.edges).toEqual([["A2", "B"]]);
    expect(out.positions).toEqual({ A2: { x: 1, y: 2 }, B: { x: 3, y: 4 } });
    expect(out.pinned).toEqual(["A2"]);
    expect(out.hidden).toEqual(["A2"]);
  });

  it("catches several renames landing in one save", () => {
    const start = data({
      edges: [
        ["A", "B"],
        ["B", "C"],
      ],
    });
    const out = reconcileCards(
      start,
      [card("A", "a"), card("B", "b"), card("C", "c")],
      [card("A2", "a"), card("B2", "b"), card("C", "c")],
    );
    expect(out.edges).toEqual([
      ["A2", "B2"],
      ["B2", "C"],
    ]);
  });

  it("does not treat a delete plus an unrelated add as a rename", () => {
    const start = data({ edges: [["A", "B"]] });
    const out = reconcileCards(
      start,
      [card("A", "old body"), card("B")],
      [card("Z", "new body"), card("B")],
    );
    expect(out).toBe(start);
  });

  it("refuses to guess when bodies are ambiguous", () => {
    const start = data({
      edges: [
        ["A", "C"],
        ["B", "C"],
      ],
    });
    // Two empty-bodied cards renamed at once: which went where?
    const out = reconcileCards(
      start,
      [card("A", ""), card("B", ""), card("C")],
      [card("X", ""), card("Y", ""), card("C")],
    );
    expect(out).toBe(start);
  });

  it("keeps entries for cards that vanished, so they return intact", () => {
    // e.g. an unclosed code fence mid-edit swallows card B for one autosave.
    const start = data({
      edges: [["A", "B"]],
      positions: { A: { x: 0, y: 0 }, B: { x: 5, y: 5 } },
    });
    const gone = reconcileCards(start, [card("A"), card("B")], [card("A")]);
    expect(gone).toBe(start);
    const back = reconcileCards(gone, [card("A")], [card("A"), card("B")]);
    expect(back).toBe(start);
  });

  it("follows a heading through keystroke-by-keystroke edits", () => {
    const steps = ["Plan", "Pla", "Plans", "Plans for Q1"];
    let d = data({ edges: [["Plan", "Other"]] });
    for (let i = 1; i < steps.length; i++) {
      d = reconcileCards(
        d,
        [card(steps[i - 1], "body"), card("Other")],
        [card(steps[i], "body"), card("Other")],
      );
    }
    expect(d.edges).toEqual([["Plans for Q1", "Other"]]);
  });

  it("never changes anything when the headings are unchanged", () => {
    const cards = fc.uniqueArray(
      fc.record({ heading: fc.string(), content: fc.string() }),
      { selector: (c) => c.heading },
    );
    fc.assert(
      fc.property(cards, fc.array(fc.string()), (cs, bodies) => {
        const edited = cs.map((c, i) => ({
          ...c,
          content: bodies[i] ?? c.content,
        }));
        const start = data({ edges: [["a", "b"]], pinned: ["a"] });
        expect(reconcileCards(start, cs, edited)).toBe(start);
      }),
    );
  });

  it("preserves the number of live links across any set of renames", () => {
    // Distinct headings with distinct bodies, a random graph over them, and
    // a random subset renamed: every edge should survive under new names.
    const arb = fc
      .uniqueArray(fc.string({ minLength: 1 }), { minLength: 2, maxLength: 8 })
      .chain((headings) =>
        fc.record({
          headings: fc.constant(headings),
          edges: fc.uniqueArray(
            fc
              .tuple(
                fc.nat({ max: headings.length - 1 }),
                fc.nat({ max: headings.length - 1 }),
              )
              .filter(([a, b]) => a < b),
            { selector: ([a, b]) => `${a},${b}` },
          ),
          renamed: fc.array(fc.boolean(), {
            minLength: headings.length,
            maxLength: headings.length,
          }),
        }),
      );
    fc.assert(
      fc.property(arb, ({ headings, edges, renamed }) => {
        // Suffix guarantees new names never collide with old ones.
        const newName = (i: number) =>
          renamed[i] ? `${headings[i]}\u0000renamed` : headings[i];
        const before = headings.map((h, i) => card(h, `body ${i}`));
        const after = headings.map((_, i) => card(newName(i), `body ${i}`));
        const start = data({
          edges: edges.map(([a, b]) => [headings[a], headings[b]]),
        });
        const out = reconcileCards(start, before, after);
        expect(out.edges).toEqual(
          edges.map(([a, b]) => [newName(a), newName(b)]),
        );
      }),
    );
  });
});
