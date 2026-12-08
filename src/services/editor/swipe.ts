/**
 * Swipe a line sideways (docs/05-line-mapping.md §3). Pure. `dx` > 0 is to the right.
 * - Right, past the first stop: hide until tomorrow at the hide time ("quick").
 * - Right, past the second stop: choose until when ("pick").
 * - Left, past the first stop: move the line to the top of the page ("top").
 * - Released before the first stop: nothing (the line slides back).
 */

export type SwipeStage = "none" | "quick" | "pick" | "top";

/** Sideways movement (px) before the gesture counts as a swipe (and not a tap or a scroll). */
export const SWIPE_START_PX = 10;

/** The two stops, as a share of the line's width (with a minimum in px for narrow lines). */
export function swipeStops(width: number): { quick: number; pick: number } {
  return { quick: Math.max(64, width * 0.3), pick: Math.max(160, width * 0.62) };
}

export function swipeStage(dx: number, width: number): SwipeStage {
  const stops = swipeStops(width);
  if (dx < 0) return -dx >= stops.quick ? "top" : "none";
  if (dx >= stops.pick) return "pick";
  if (dx >= stops.quick) return "quick";
  return "none";
}

/**
 * Whether a movement from the start of the touch is a swipe: clearly sideways (not a vertical
 * scroll), either way, and past SWIPE_START_PX.
 * "scroll" = mostly vertical or too diagonal: the gesture is left to the browser.
 */
export function swipeIntent(dx: number, dy: number): "swipe" | "scroll" | "undecided" {
  const ax = Math.abs(dx);
  const ay = Math.abs(dy);
  if (ay > SWIPE_START_PX && ay >= ax) return "scroll";
  if (ax > SWIPE_START_PX && ax > ay * 1.5) return "swipe";
  if (ax > SWIPE_START_PX) return "scroll"; // too diagonal
  return "undecided";
}
