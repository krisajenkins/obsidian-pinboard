export interface Card {
  /** The heading text, used as the card's identity. */
  heading: string;
  /** Heading level (2 for ##, 3 for ###, etc). */
  level: number;
  /** Raw markdown content under this heading (excluding the heading). */
  content: string;
  /** Line number of the heading in the source file. */
  line: number;
}

export interface Position {
  x: number;
  y: number;
}

/** Card heading → position. */
export type CardPositions = Record<string, Position>;

/** An undirected link between two cards, identified by heading. Order is
 * not significant — [a, b] and [b, a] are the same edge. */
export type Edge = [string, string];

export interface Viewport {
  offsetX: number;
  offsetY: number;
  scale: number;
}

/**
 * The sidecar file format (`.pinboard.json`). The markdown file is the source
 * of truth for card *content*; this file is the source of truth for the
 * graph: which cards link to which, where they last settled, what's pinned,
 * and what's been removed from the board.
 */
export interface PinboardData {
  /** Undirected links between cards. */
  edges: Edge[];
  /** Last-computed layout position (top-left) for each card. */
  positions: CardPositions;
  /** Headings of cards pinned in place (ignored by relayout). */
  pinned: string[];
  /** Headings of cards removed from the board (shown in the inbox). */
  hidden: string[];
  /** Saved pan/zoom. */
  viewport?: Viewport;
}
