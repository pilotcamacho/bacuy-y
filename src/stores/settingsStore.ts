import { create } from "zustand";
import { getDb } from "@/lib/db/instance";
import { emit, subscribe } from "@/lib/events";
import type { SettingRow } from "@/lib/db/types";
import { settingId } from "@/lib/ids";
import { DEFAULT_HIDE_TIME, HIDE_TIME_KEY, formatHideTime, hideTimeOf, type HideTime } from "@/services/settings/hideTime";
import { nowIso } from "@/services/sync/clock";

/**
 * The user's synced preferences (model `Setting`, one row per key, last edit wins like every
 * row). Device-only preferences (language, theme, gratitude schedule) stay in `lib/kv`.
 * Read from LocalDb when the session is ready, and again after a sync that changed rows or a
 * write in another tab. Until then the defaults apply.
 */

interface SettingsState {
  /** When the day-based "hide until…" choices end (services/settings/hideTime). */
  hideTime: HideTime;
  load(): Promise<void>;
  setHideTime(ownerSub: string, time: HideTime): Promise<void>;
}

let unsubscribe: (() => void) | null = null;

function pick(rows: SettingRow[], key: string): string | null {
  const row = rows.find((r) => r.key === key && !r.deletedAt);
  return row?.value ?? null;
}

export const useSettingsStore = create<SettingsState>()((set, get) => ({
  hideTime: DEFAULT_HIDE_TIME,

  async load() {
    unsubscribe ??= subscribe((event, fromOtherTab) => {
      if ((event.type === "synced" && event.changed) || (event.type === "localWrite" && fromOtherTab)) {
        void get().load().catch((e) => console.error("[bacuyy] could not read the settings", e));
      }
      if (event.type === "signedOut") resetSettingsStore();
    });
    const rows = await (await getDb()).getAll("Setting");
    set({ hideTime: hideTimeOf(pick(rows, HIDE_TIME_KEY)) });
  },

  async setHideTime(ownerSub, time) {
    set({ hideTime: time });
    const db = await getDb();
    const id = settingId(ownerSub, HIDE_TIME_KEY);
    const existing = await db.get("Setting", id);
    const { dirty: _dirty, ...base } = existing ?? { dirty: 0 };
    await db.putLocal("Setting", {
      ...base,
      id,
      key: HIDE_TIME_KEY,
      value: formatHideTime(time),
      editedAt: nowIso(),
      deletedAt: null,
    });
    emit({ type: "localWrite" }); // the sync engine pushes soon; other tabs reload
  },
}));

export function resetSettingsStore(): void {
  unsubscribe?.();
  unsubscribe = null;
  useSettingsStore.setState({ hideTime: DEFAULT_HIDE_TIME });
}
