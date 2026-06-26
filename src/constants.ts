// Card dimensions
export const CARD_WIDTH = 320;
export const CARD_HEIGHT = 150;

// Canvas zoom & interaction
export const MIN_SCALE = 0.2;
export const MAX_SCALE = 3;

// "Fit all" needs to zoom out further than the interactive floor: a stray card
// far from the cluster can require a smaller scale to bring everything on
// screen. Clamping fit up to MIN_SCALE would overflow the viewport and clip
// both the cluster top and the stray card. This floor only stops truly
// degenerate (kilometres-wide) boxes.
export const FIT_MIN_SCALE = 0.02;

// Empty margin (board units) left around the cards when fitting them to view.
export const FIT_PADDING = 60;
export const DRAG_THRESHOLD = 3;
export const PAN_STEP = 80;

// Initial grid placement (before the first relayout)
export const GRID_COLS = 4;
export const ORIGIN_X = 40;
export const ORIGIN_Y = 40;
export const ROW_HEIGHT = 240;
export const COL_SPACING = CARD_WIDTH + 80;

// When new sections appear in an already-laid-out document, drop their cards at
// the viewport centre (so they show up where the user is looking) and cascade
// multiples so they don't perfectly overlap.
export const NEW_CARD_CASCADE = 36;

// Force-directed layout (WebCola)
export const LINK_DISTANCE = 240;
export const NODE_MARGIN = 48;
export const LAYOUT_ITERATIONS = 60;
export const RELAYOUT_ANIM_MS = 650;

// After a relayout, separate connected clusters by at least this gap so they
// never interleave, tiling them into a roughly window-shaped arrangement.
export const CLUSTER_GUTTER = 160;

// A single connected cluster's shape is whatever the force layout produced and
// is often portrait. After packing we stretch the whole board along its
// deficient axis toward the window's aspect ratio. The stretch is capped and
// damped so it nudges rather than distorts, and only ever spreads cards apart
// (so it can never introduce overlaps).
export const MAX_STRETCH = 2.2;
export const STRETCH_DAMP = 0.85;

// Edges are drawn as drooping yarn. The string sags downward by this fraction
// of the straight-line distance between two cards, capped so long links don't
// dangle to the floor.
export const EDGE_SAG_RATIO = 0.14;
export const EDGE_MAX_SAG = 90;

// Persistence
export const SAVE_DEBOUNCE_MS = 500;
export const SIDECAR_EXTENSION = ".pinboard.json";
