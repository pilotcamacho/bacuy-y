/**
 * The time of day the day-based "hide until…" choices end at (docs/05-line-mapping.md §5): the
 * fast hide (swipe, Ctrl+Shift+H, ☾) and the presets Mañana / Lunes / En un mes. One value per
 * user, synced to every device (model `Setting`, key `hideTime`, value `"HH:mm"`). Pure.
 *
 * Allowed from 03:00 (when the app's day starts, lib/day) to 12:00: earlier, "tomorrow 02:00"
 * picked at 01:00 would be a whole day away, because before 03:00 the night still belongs to the
 * day before.
 */

export const HIDE_TIME_KEY = "hideTime";

export interface HideTime {
  hour: number;
  minute: number;
}

export const DEFAULT_HIDE_TIME: HideTime = { hour: 6, minute: 0 };
export const HIDE_TIME_MIN = "03:00";
export const HIDE_TIME_MAX = "12:00";

const pad = (n: number) => String(n).padStart(2, "0");

/** `{ hour: 6, minute: 0 }` → `"06:00"` (the stored value and the time input's value). */
export function formatHideTime(t: HideTime): string {
  return `${pad(t.hour)}:${pad(t.minute)}`;
}

/** `"06:00"` → `{ hour: 6, minute: 0 }`; null when malformed or outside 03:00–12:00. */
export function parseHideTime(value: string | null | undefined): HideTime | null {
  const m = /^(\d{1,2}):(\d{2})$/.exec(value?.trim() ?? "");
  if (!m) return null;
  const hour = Number(m[1]);
  const minute = Number(m[2]);
  if (hour > 23 || minute > 59) return null;
  const text = formatHideTime({ hour, minute });
  if (text < HIDE_TIME_MIN || text > HIDE_TIME_MAX) return null;
  return { hour, minute };
}

/** The stored value, or the default when there is none or it is not valid. */
export function hideTimeOf(value: string | null | undefined): HideTime {
  return parseHideTime(value) ?? DEFAULT_HIDE_TIME;
}
