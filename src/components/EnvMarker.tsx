import { useTranslation } from "react-i18next";
import { APP_ENV_MARKER, type EnvMarker } from "@/lib/appEnv";

/**
 * STAGE / DEV only (lib/appEnv.ts): a thin stripe fixed along the top edge of every screen. It
 * floats over the page (no layout change) and never takes clicks. PROD renders nothing.
 */
export function EnvStripe({ marker = APP_ENV_MARKER }: { marker?: EnvMarker | null }) {
  if (!marker) return null;
  return (
    <div
      aria-hidden="true"
      data-testid="env-stripe"
      className="pointer-events-none fixed inset-x-0 top-0 z-[60] h-1"
      style={{ backgroundColor: marker.color }}
    />
  );
}

/** STAGE / DEV only: the pill next to the app name. */
export function EnvBadge({ marker = APP_ENV_MARKER }: { marker?: EnvMarker | null }) {
  const { t } = useTranslation();
  if (!marker) return null;
  return (
    <span
      data-testid="env-badge"
      className="rounded px-1.5 py-0.5 align-middle text-[0.7rem] font-bold leading-none tracking-wide text-white"
      style={{ backgroundColor: marker.color }}
    >
      {t(marker.labelKey)}
    </span>
  );
}
