/**
 * Declarative keymap: each shortcut is a key string → description + handler.
 *
 * Key strings use "mod+key" notation where "mod" matches Cmd (Mac) or Ctrl.
 * Modifiers are lowercased and joined with "+": "mod+a", "shift+mod+z", etc.
 * Plain keys are just the key name: "z", "v", "h".
 *
 * The handler receives the original KeyboardEvent so it can preventDefault()
 * if needed.  Return value is ignored.
 */

export interface Shortcut {
  description: string;
  handler: (e: KeyboardEvent) => void;
}

export type Keymap = Map<string, Shortcut>;

/** Build a key string from a KeyboardEvent, normalising Cmd/Ctrl to "mod". */
export function eventToKey(e: KeyboardEvent): string {
  const parts: string[] = [];
  if (e.metaKey || e.ctrlKey) parts.push("mod");
  if (e.shiftKey) parts.push("shift");
  if (e.altKey) parts.push("alt");
  // Avoid duplicating modifier names as the key itself
  const key = e.key.toLowerCase();
  if (!["meta", "control", "shift", "alt"].includes(key)) {
    parts.push(key);
  }
  return parts.join("+");
}

/** Dispatch a KeyboardEvent against a keymap.  Returns true if handled. */
export function dispatchKeymap(keymap: Keymap, e: KeyboardEvent): boolean {
  const shortcut = keymap.get(eventToKey(e));
  if (shortcut) {
    shortcut.handler(e);
    return true;
  }
  return false;
}

/**
 * Merge multiple keymaps into one.  Later maps win on collision.
 * Useful for combining canvas-level and app-level shortcuts into
 * a single list for a help panel.
 */
export function mergeKeymaps(...maps: Keymap[]): Keymap {
  const merged: Keymap = new Map();
  for (const map of maps) {
    for (const [key, shortcut] of map) {
      merged.set(key, shortcut);
    }
  }
  return merged;
}

/** Arrow key names → the symbol to show for them in the help panel. */
const ARROW_SYMBOLS: Record<string, string> = {
  arrowleft: "←",
  arrowup: "↑",
  arrowdown: "↓",
  arrowright: "→",
};

/** Display order for a collapsed arrow cluster: the inverted-T reading order. */
const ARROW_ORDER = ["arrowleft", "arrowup", "arrowdown", "arrowright"];

/**
 * Format a key string for display.  "mod+a" → "Cmd+a" (Mac) or "Ctrl+a",
 * "arrowleft" → "←".  Collapses consecutive digit keys like "1"–"9", and
 * consecutive arrow keys, when used with `formatKeymapEntries`.
 */
export function formatKey(key: string, isMac: boolean): string {
  const parts = key.split("+");
  // If the final key is already a shifted symbol (e.g. "?"), drop the
  // redundant "shift" modifier so it displays as just "?" instead of "Shift+?".
  const last = parts[parts.length - 1];
  const isShiftedSymbol = last.length === 1 && /[^a-z0-9]/.test(last);
  return parts
    .filter((part) => !(part === "shift" && isShiftedSymbol))
    .map((part) => {
      if (part === "mod") return isMac ? "Cmd" : "Ctrl";
      if (part === "shift") return "Shift";
      if (part === "alt") return isMac ? "Opt" : "Alt";
      return ARROW_SYMBOLS[part] ?? part;
    })
    .join("+");
}

export interface FormattedShortcut {
  key: string;
  description: string;
}

/**
 * Convert a keymap into a display-friendly list, collapsing runs of
 * consecutive digit keys (e.g. 1–9) into a single "1–9" entry and runs of
 * consecutive arrow keys into a single "←↑↓→" entry.
 *
 * At most one run is open at a time: anything that isn't a continuation of the
 * current run flushes it first.
 */
export function formatKeymapEntries(
  keymap: Keymap,
  isMac: boolean,
): FormattedShortcut[] {
  const entries = [...keymap.entries()];
  const result: FormattedShortcut[] = [];

  let digitRun: { start: number; end: number; description: string } | null =
    null;
  let arrowRun: { keys: string[]; descriptions: string[] } | null = null;

  function flushRuns() {
    if (digitRun) {
      result.push(flushDigitRun(digitRun));
      digitRun = null;
    }
    if (arrowRun) {
      result.push(flushArrowRun(arrowRun));
      arrowRun = null;
    }
  }

  for (const [key, shortcut] of entries) {
    const num = Number(key);
    if (key.length === 1 && num >= 1 && num <= 9) {
      if (digitRun && num === digitRun.end + 1) {
        digitRun.end = num;
        continue;
      }
      flushRuns();
      // Use a generic description, stripping the specific number
      const desc = shortcut.description.replace(/\s*\d+$/, "");
      digitRun = { start: num, end: num, description: desc };
    } else if (key in ARROW_SYMBOLS) {
      if (arrowRun) {
        arrowRun.keys.push(key);
        arrowRun.descriptions.push(shortcut.description);
        continue;
      }
      flushRuns();
      arrowRun = { keys: [key], descriptions: [shortcut.description] };
    } else {
      flushRuns();
      result.push({
        key: formatKey(key, isMac),
        description: shortcut.description,
      });
    }
  }
  flushRuns();
  return result;
}

function flushDigitRun(run: {
  start: number;
  end: number;
  description: string;
}): FormattedShortcut {
  const key =
    run.start === run.end ? String(run.start) : `${run.start}\u2013${run.end}`;
  return { key, description: run.description };
}

function flushArrowRun(run: {
  keys: string[];
  descriptions: string[];
}): FormattedShortcut {
  const key = ARROW_ORDER.filter((k) => run.keys.includes(k))
    .map((k) => ARROW_SYMBOLS[k])
    .join("");
  return { key, description: sharedDescription(run.descriptions) };
}

/**
 * Reduce several per-direction descriptions to the one thing they have in
 * common: "Pan left"/"Pan right"/\u2026 \u2192 "Pan".  With nothing in common we keep
 * every description rather than silently picking one.
 */
function sharedDescription(descriptions: string[]): string {
  let prefix = descriptions[0] ?? "";
  for (const desc of descriptions.slice(1)) {
    let i = 0;
    while (i < prefix.length && i < desc.length && prefix[i] === desc[i]) i++;
    prefix = prefix.slice(0, i);
  }
  const trimmed = prefix.replace(/[\s,\u2013-]+$/, "");
  return trimmed || descriptions.join(" / ");
}
