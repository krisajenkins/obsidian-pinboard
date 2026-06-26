import type { App } from "obsidian";
import { describe, expect, it } from "vitest";
import {
  addEdge,
  defaultData,
  PinboardStore,
  hideCard,
  removeEdge,
  sameEdge,
  setPinned,
  showCard,
  togglePinned,
} from "./pinboard-store";
import type { PinboardData } from "./types";

function data(overrides: Partial<PinboardData> = {}): PinboardData {
  return { ...defaultData(), ...overrides };
}

// renameHeading / pruneDeleted don't touch `app`, so a bare instance is fine.
const store = new PinboardStore(undefined as unknown as App);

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
    const out = store.renameHeading(start, "old", "new");
    expect(out.positions.new).toEqual({ x: 1, y: 2 });
    expect(out.positions.old).toBeUndefined();
    expect(out.pinned).toEqual(["new"]);
    expect(out.edges).toEqual([
      ["new", "x"],
      ["y", "new"],
    ]);
  });
});

describe("pruneDeleted", () => {
  it("drops references to headings no longer present", () => {
    const start = data({
      edges: [
        ["a", "b"],
        ["b", "gone"],
      ],
      pinned: ["a", "gone"],
      hidden: ["dead"],
      positions: { a: { x: 0, y: 0 }, gone: { x: 1, y: 1 } },
    });
    const out = store.pruneDeleted(start, ["a", "b"]);
    expect(out.edges).toEqual([["a", "b"]]);
    expect(out.pinned).toEqual(["a"]);
    expect(out.hidden).toEqual([]);
    expect(out.positions).toEqual({ a: { x: 0, y: 0 } });
  });
});
