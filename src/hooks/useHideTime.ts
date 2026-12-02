import { useMemo } from "react";
import { useTranslation } from "react-i18next";
import type { HideTime } from "@/services/settings/hideTime";
import { useSettingsStore } from "@/stores/settingsStore";

/** The user's hide time (Settings) and its label in the active locale ("6:00", "6:00 AM"). */
export function useHideTime(): { time: HideTime; label: string } {
  const { i18n } = useTranslation();
  const time = useSettingsStore((s) => s.hideTime);
  const label = useMemo(
    () =>
      new Intl.DateTimeFormat(i18n.resolvedLanguage, { hour: "numeric", minute: "2-digit" }).format(
        new Date(2000, 0, 1, time.hour, time.minute),
      ),
    [time, i18n.resolvedLanguage],
  );
  return { time, label };
}
