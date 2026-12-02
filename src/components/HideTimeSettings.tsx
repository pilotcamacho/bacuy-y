import { useId, useState } from "react";
import { useTranslation } from "react-i18next";
import { useAuth } from "@/hooks/useAuth";
import { HIDE_TIME_MAX, HIDE_TIME_MIN, formatHideTime, parseHideTime } from "@/services/settings/hideTime";
import { useSettingsStore } from "@/stores/settingsStore";

const INPUT =
  "rounded border border-neutral-300 bg-white px-2 py-1 text-sm outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 dark:border-neutral-700 dark:bg-neutral-900";

/**
 * Settings: when "hide until tomorrow" (and Monday, in a month) ends. Synced to every device
 * (model `Setting`, services/settings/hideTime). Only a valid time is saved.
 */
export function HideTimeSettings() {
  const { t } = useTranslation();
  const auth = useAuth();
  const ownerSub = auth.status === "signedIn" ? auth.user.userId : null;
  const hideTime = useSettingsStore((s) => s.hideTime);
  const [text, setText] = useState(() => formatHideTime(hideTime));
  const inputId = useId();
  const hintId = useId();

  // A new stored value (saved here, or synced from another device) replaces what is shown.
  const stored = formatHideTime(hideTime);
  const [shown, setShown] = useState(stored);
  if (shown !== stored) {
    setShown(stored);
    setText(stored);
  }

  const valid = parseHideTime(text) !== null;

  return (
    <section className="space-y-2 border-t border-neutral-200 pt-4 dark:border-neutral-800" data-testid="hide-time-settings">
      <label htmlFor={inputId} className="block font-semibold">
        {t("settings.hideTime")}
      </label>
      <input
        id={inputId}
        type="time"
        className={INPUT}
        value={text}
        min={HIDE_TIME_MIN}
        max={HIDE_TIME_MAX}
        step={300}
        required
        aria-invalid={!valid || undefined}
        aria-describedby={hintId}
        data-testid="settings-hide-time"
        onChange={(e) => {
          setText(e.target.value);
          const next = parseHideTime(e.target.value);
          if (next && ownerSub && formatHideTime(next) !== stored) {
            void useSettingsStore
              .getState()
              .setHideTime(ownerSub, next)
              .catch((err) => console.error("[bacuyy] could not save the hide time", err));
          }
        }}
      />
      <p id={hintId} className="text-xs text-neutral-500 dark:text-neutral-400">
        {valid ? t("settings.hideTimeHint") : <span className="text-red-700 dark:text-red-400">{t("settings.hideTimeInvalid")}</span>}
      </p>
    </section>
  );
}
