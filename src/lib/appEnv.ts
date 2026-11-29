/**
 * Which deployment this build is (CLAUDE.md, Environments): PROD (branch `main`), STAGE (any
 * other Amplify branch, e.g. `stage`) or DEV (a build on a developer's machine). Decided at build
 * time in vite.config.ts and baked into the bundle as `import.meta.env.VITE_APP_ENV`, like
 * amplify_outputs.json, so a build can never show another environment's markers.
 *
 * PROD shows nothing extra. STAGE and DEV get markers that change nothing else in the layout: an
 * orange (gray) stripe along the top edge, a pill next to the app name, the status bar color,
 * the tab title, and icons with a band (scripts/icons.mjs).
 */
export type AppEnv = "prod" | "stage" | "dev";

/** `override` (VITE_APP_ENV, e.g. to preview a STAGE build locally) wins; else from the branch. */
export function appEnvFor(branch: string | undefined, override?: string): AppEnv {
  if (override === "prod" || override === "stage" || override === "dev") return override;
  if (!branch) return "dev";
  return branch === "main" ? "prod" : "stage";
}

export interface EnvMarker {
  /** i18n key of the pill (`env.stage`, `env.dev`). */
  labelKey: string;
  /** Plain label for places i18n cannot reach (tab title, manifest, icon band). */
  label: string;
  /** Stripe, pill, status bar, icon band. */
  color: string;
}

export const ENV_MARKERS: Record<AppEnv, EnvMarker | null> = {
  prod: null,
  stage: { labelKey: "env.stage", label: "STAGE", color: "#ea580c" },
  dev: { labelKey: "env.dev", label: "DEV", color: "#525252" },
};

/**
 * This build's environment. vite.config.ts replaces `import.meta.env.VITE_APP_ENV` with a
 * literal; the config itself imports this file under Node, where `import.meta.env` is undefined.
 */
const BUILT: string | undefined = typeof import.meta.env === "undefined" ? undefined : import.meta.env.VITE_APP_ENV;
export const APP_ENV: AppEnv = appEnvFor(undefined, BUILT ?? "prod");
export const APP_ENV_MARKER: EnvMarker | null = ENV_MARKERS[APP_ENV];
