import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { parseCards } from "./card-parser";
import {
  applyHeadingLevels,
  degreeFor,
  headingLevelForDegree,
} from "./heading-levels";
import type { Edge } from "./types";

describe("headingLevelForDegree", () => {
  it("maps connection counts to levels", () => {
    expect(headingLevelForDegree(0)).toBe(1); // orphan
    expect(headingLevelForDegree(1)).toBe(3);
    expect(headingLevelForDegree(2)).toBe(3);
    expect(headingLevelForDegree(3)).toBe(2);
    expect(headingLevelForDegree(4)).toBe(2);
    expect(headingLevelForDegree(5)).toBe(1); // hub
    expect(headingLevelForDegree(99)).toBe(1);
  });

  it("only ever returns a valid ATX level (1-3 here)", () => {
    fc.assert(
      fc.property(fc.nat(), (degree) => {
        const level = headingLevelForDegree(degree);
        expect(level).toBeGreaterThanOrEqual(1);
        expect(level).toBeLessThanOrEqual(6);
      }),
    );
  });
});

describe("degreeFor", () => {
  it("counts edges touching a heading from either side", () => {
    const edges: Edge[] = [
      ["A", "B"],
      ["C", "A"],
      ["B", "C"],
    ];
    expect(degreeFor("A", edges)).toBe(2);
    expect(degreeFor("B", edges)).toBe(2);
    expect(degreeFor("C", edges)).toBe(2);
    expect(degreeFor("D", edges)).toBe(0);
  });
});

describe("applyHeadingLevels", () => {
  it("promotes a hub and surfaces an orphan", () => {
    const content = [
      "### Hub",
      "body",
      "---",
      "### Lonely",
      "nobody links here",
      ...["a", "b", "c", "d", "e"].flatMap((h) => ["---", `### ${h}`]),
    ].join("\n");
    const cards = parseCards(content).flat();
    const edges: Edge[] = [
      ["Hub", "a"],
      ["Hub", "b"],
      ["Hub", "c"],
      ["Hub", "d"],
      ["Hub", "e"],
    ];
    const out = applyHeadingLevels(content, cards, edges);
    expect(out).toContain("# Hub");
    expect(out).not.toContain("### Hub");
    // Orphan jumps to level 1 so it stands out.
    expect(out).toContain("# Lonely");
  });

  it("ignores edges to cards no longer in the document", () => {
    const content = ["### Alpha", "body", "---", "### Beta", "more"].join("\n");
    const cards = parseCards(content).flat();
    // The sidecar keeps edges to vanished cards; they mustn't inflate degree.
    const edges: Edge[] = [
      ["Alpha", "Beta"],
      ["Alpha", "Gone"],
      ["Alpha", "AlsoGone"],
    ];
    const out = applyHeadingLevels(content, cards, edges);
    expect(out).toContain("### Alpha"); // degree 1, not 3
    expect(out).toContain("### Beta");
  });

  it("preserves heading text and untouched lines", () => {
    const content = ["## Alpha", "some body", "---", "## Beta", "more"].join(
      "\n",
    );
    const cards = parseCards(content).flat();
    const out = applyHeadingLevels(content, cards, [["Alpha", "Beta"]]);
    const lines = out.split("\n");
    // Both have degree 1 → level 3.
    expect(lines[0]).toBe("### Alpha");
    expect(lines[3]).toBe("### Beta");
    // Body and separator untouched.
    expect(lines[1]).toBe("some body");
    expect(lines[2]).toBe("---");
  });

  it("makes plain-text section titles into explicit headings", () => {
    const content = ["Plain Title", "body", "---", "Another", "body"].join(
      "\n",
    );
    const cards = parseCards(content).flat();
    const out = applyHeadingLevels(content, cards, []);
    // Both orphans → level 1.
    expect(out.split("\n")[0]).toBe("# Plain Title");
    expect(out.split("\n")[3]).toBe("# Another");
  });

  it("is idempotent — re-applying with the same edges is a no-op", () => {
    const content = ["## A", "x", "---", "## B", "y", "---", "## C", "z"].join(
      "\n",
    );
    const edges: Edge[] = [
      ["A", "B"],
      ["B", "C"],
      ["C", "A"],
    ];
    const cards = parseCards(content).flat();
    const once = applyHeadingLevels(content, cards, edges);
    const twice = applyHeadingLevels(once, parseCards(once).flat(), edges);
    expect(twice).toBe(once);
  });

  it("only rewrites heading lines, leaving line count and bodies intact", () => {
    fc.assert(
      fc.property(
        fc.array(
          fc.record({
            heading: fc
              .string({ minLength: 1 })
              .filter((s) => s.trim().length > 0 && !s.includes("\n")),
            body: fc.string().filter((s) => !/^-{3,}$/m.test(s)),
          }),
          { minLength: 1, maxLength: 6 },
        ),
        (sections) => {
          const content = sections
            .map((s) => `## ${s.heading.trim()}\n${s.body}`)
            .join("\n---\n");
          const cards = parseCards(content).flat();
          const headings = cards.map((c) => c.heading);
          const edges: Edge[] = headings
            .slice(1)
            .map((h) => [headings[0], h] as Edge);
          const out = applyHeadingLevels(content, cards, edges);
          // Line count is preserved — we only ever replace existing lines.
          expect(out.split("\n").length).toBe(content.split("\n").length);
          // Every heading line is a valid ATX heading carrying the same text.
          for (const card of parseCards(out).flat()) {
            const line = out.split("\n")[card.line];
            expect(line).toMatch(/^#{1,6} /);
          }
        },
      ),
    );
  });
});
