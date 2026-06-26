export interface Section {
  text: string;
  firstLine: number;
  columnBreakBefore: boolean;
}

/**
 * If lines[0] is `---`, scans for a closing `---` and returns the line
 * index of the first body line (after frontmatter). Returns 0 if no
 * frontmatter is detected or if the frontmatter is unclosed.
 */
export function findBodyStart(lines: string[]): number {
  if (lines[0]?.trim() !== "---") return 0;
  for (let i = 1; i < lines.length; i++) {
    if (lines[i].trim() === "---") return i + 1;
  }
  return 0;
}

/**
 * Split lines into sections at separator lines (3+ dashes), respecting fenced
 * code blocks (``` or ~~~). Returns all sections including empty ones.
 * Handles both `---` (vertical) and `----` (horizontal) separators.
 */
export function splitOnSeparators(
  lines: string[],
  startLine: number,
): Section[] {
  const sections: Section[] = [];
  let sectionStart = startLine;
  let inCodeFence = false;
  let fenceChar = "";
  let fenceLen = 0;
  let nextIsColumnBreak = false;

  for (let i = startLine; i < lines.length; i++) {
    const trimmed = lines[i].trim();

    if (inCodeFence) {
      // Closing fence: all same char, at least fenceLen long, no other content
      if (
        trimmed.length >= fenceLen &&
        [...trimmed].every((c) => c === fenceChar)
      ) {
        inCodeFence = false;
      }
    } else {
      const openMatch = trimmed.match(/^(`{3,}|~{3,})/);
      if (openMatch) {
        fenceChar = openMatch[1][0];
        fenceLen = openMatch[1].length;
        inCodeFence = true;
      } else if (/^-{3,}$/.test(trimmed)) {
        sections.push({
          text: lines.slice(sectionStart, i).join("\n"),
          firstLine: sectionStart,
          columnBreakBefore: nextIsColumnBreak,
        });
        nextIsColumnBreak = trimmed.length >= 4;
        sectionStart = i + 1;
      }
    }
  }

  sections.push({
    text: lines.slice(sectionStart).join("\n"),
    firstLine: sectionStart,
    columnBreakBefore: nextIsColumnBreak,
  });

  return sections;
}
