// Card dimensions
export const CARD_WIDTH = 320;
export const CARD_HEIGHT = 150;

// Canvas zoom & interaction
export const MIN_SCALE = 0.2;
export const MAX_SCALE = 3;
export const DRAG_THRESHOLD = 3;
export const PAN_STEP = 80;

// Initial grid placement (before the first relayout)
export const GRID_COLS = 4;
export const ORIGIN_X = 40;
export const ORIGIN_Y = 40;
export const ROW_HEIGHT = 240;
export const COL_SPACING = CARD_WIDTH + 80;

// Force-directed layout (WebCola)
export const LINK_DISTANCE = 240;
export const NODE_MARGIN = 48;
export const LAYOUT_ITERATIONS = 60;
export const RELAYOUT_ANIM_MS = 650;

// After a relayout, separate connected clusters by at least this gap so they
// never interleave, tiling them into a roughly window-shaped arrangement.
export const CLUSTER_GUTTER = 160;

// Persistence
export const SAVE_DEBOUNCE_MS = 500;
export const SIDECAR_EXTENSION = ".graph.json";
