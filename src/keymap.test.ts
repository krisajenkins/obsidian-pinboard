import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { formatKey, formatKeymapEntries, type Keymap } from "./keymap";

/** Build a keymap from [key, description] pairs; handlers are irrelevant here. */
function keymapOf(...pairs: [string, string][]): Keymap {
  return new Map(
    pairs.map(([key, description]) => [key, { description, handler() {} }]),
  );
}

const ARROWS: [string, string][] = [
  ["arrowleft", "Pan left"],
  ["arrowright", "Pan right"],
  ["arrowup", "Pan up"],
  ["arrowdown", "Pan down"],
];

describe("formatKey", () => {
  it("renders modifiers per platform", () => {
    expect(formatKey("mod+a", true)).toBe("Cmd+a");
    expect(formatKey("mod+a", false)).toBe("Ctrl+a");
    expect(formatKey("alt+a", true)).toBe("Opt+a");
  });

  it("renders arrow keys as symbols", () => {
    expect(formatKey("arrowleft", true)).toBe("←");
    expect(formatKey("arrowdown", true)).toBe("↓");
    expect(formatKey("mod+arrowright", true)).toBe("Cmd+→");
  });

  it("drops a redundant shift on an already-shifted symbol", () => {
    expect(formatKey("shift+?", true)).toBe("?");
  });
});

describe("formatKeymapEntries", () => {
  it("collapses a run of arrow keys into one entry", () => {
    const entries = formatKeymapEntries(keymapOf(...ARROWS), true);
    expect(entries).toEqual([{ key: "←↑↓→", description: "Pan" }]);
  });

  it("orders the symbols consistently regardless of binding order", () => {
    const shuffled = keymapOf(ARROWS[3], ARROWS[1], ARROWS[0], ARROWS[2]);
    expect(formatKeymapEntries(shuffled, true)[0].key).toBe("←↑↓→");
  });

  it("collapses a partial arrow cluster", () => {
    const entries = formatKeymapEntries(keymapOf(ARROWS[0], ARROWS[1]), true);
    expect(entries).toEqual([{ key: "←→", description: "Pan" }]);
  });

  it("keeps a lone arrow key as a symbol with its own description", () => {
    expect(formatKeymapEntries(keymapOf(ARROWS[2]), true)).toEqual([
      { key: "↑", description: "Pan up" },
    ]);
  });

  it("keeps every description when they share no common prefix", () => {
    const entries = formatKeymapEntries(
      keymapOf(["arrowup", "Scroll up"], ["arrowdown", "Jump to end"]),
      true,
    );
    expect(entries).toEqual([
      { key: "↑↓", description: "Scroll up / Jump to end" },
    ]);
  });

  it("does not merge arrow runs separated by another shortcut", () => {
    const entries = formatKeymapEntries(
      keymapOf(ARROWS[0], ["r", "Relayout"], ARROWS[1]),
      true,
    );
    expect(entries).toEqual([
      { key: "←", description: "Pan left" },
      { key: "r", description: "Relayout" },
      { key: "→", description: "Pan right" },
    ]);
  });

  it("still collapses digit runs, and flushes them around arrows", () => {
    const entries = formatKeymapEntries(
      keymapOf(
        ["1", "Set heading level 1"],
        ["2", "Set heading level 2"],
        ["3", "Set heading level 3"],
        ...ARROWS,
      ),
      true,
    );
    expect(entries).toEqual([
      { key: "1–3", description: "Set heading level" },
      { key: "←↑↓→", description: "Pan" },
    ]);
  });

  it("emits one entry per shortcut when nothing is collapsible", () => {
    const plainKey = fc.constantFrom("a", "r", "z", "?", "mod+s", "shift+q");
    fc.assert(
      fc.property(
        fc.uniqueArray(plainKey, { minLength: 1 }),
        fc.boolean(),
        (keys, isMac) => {
          const km = keymapOf(
            ...keys.map((k): [string, string] => [k, `do ${k}`]),
          );
          expect(formatKeymapEntries(km, isMac)).toHaveLength(keys.length);
        },
      ),
    );
  });

  it("never emits more entries than the keymap has bindings", () => {
    const anyKey = fc.constantFrom(
      "a",
      "r",
      "1",
      "2",
      "3",
      "arrowleft",
      "arrowright",
      "arrowup",
      "arrowdown",
      "mod+s",
    );
    fc.assert(
      fc.property(
        fc.uniqueArray(anyKey, { minLength: 1 }),
        fc.boolean(),
        (keys, isMac) => {
          const km = keymapOf(
            ...keys.map((k): [string, string] => [k, `do ${k}`]),
          );
          const entries = formatKeymapEntries(km, isMac);
          expect(entries.length).toBeLessThanOrEqual(keys.length);
          expect(entries.every((e) => e.key.length > 0)).toBe(true);
        },
      ),
    );
  });
});
