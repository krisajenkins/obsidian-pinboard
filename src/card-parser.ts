import type { Card } from "./types";
import { findBodyStart, splitOnSeparators } from "./section-utils";

const headingRegex = /^(#{1,6})\s+(.+)$/m;

export function parseCards(content: string): Card[][] {
  const lines = content.split("\n");
  const bodyStart = findBodyStart(lines);
  const allSections = splitOnSeparators(lines, bodyStart);

  // No --- separators found — show empty state
  if (allSections.length <= 1) return [];

  const columns: Card[][] = [];
  let currentColumn: Card[] = [];

  for (const section of allSections) {
    if (section.text.trim() === "") continue;

    // Start a new column on a horizontal (----) break
    if (section.columnBreakBefore && currentColumn.length > 0) {
      columns.push(currentColumn);
      currentColumn = [];
    }

    const match = headingRegex.exec(section.text);
    if (match) {
      const level = match[1].length;
      const heading = match[2];
      const linesBeforeHeading =
        section.text.slice(0, match.index).split("\n").length - 1;
      const cardContent =
        section.text.slice(0, match.index) +
        section.text.slice(match.index + match[0].length);
      currentColumn.push({
        heading,
        level,
        content: cardContent.trim(),
        line: section.firstLine + linesBeforeHeading,
      });
    } else {
      const sectionLines = section.text.split("\n");
      const firstNonEmpty = sectionLines.findIndex((l) => l.trim() !== "");
      if (firstNonEmpty === -1) continue;

      const heading = sectionLines[firstNonEmpty].trim();
      const cardContent = [
        ...sectionLines.slice(0, firstNonEmpty),
        ...sectionLines.slice(firstNonEmpty + 1),
      ].join("\n");
      currentColumn.push({
        heading,
        level: 2,
        content: cardContent.trim(),
        line: section.firstLine + firstNonEmpty,
      });
    }
  }

  if (currentColumn.length > 0) {
    columns.push(currentColumn);
  }

  return columns;
}
