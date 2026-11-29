/// <reference types="vitest/config" />
import { fileURLToPath, URL } from "node:url";
import { defineConfig, loadEnv, type Plugin } from "vite";
import react from "@vitejs/plugin-react";
import { VitePWA } from "vite-plugin-pwa";
import { appEnvFor, ENV_MARKERS } from "./src/lib/appEnv";

// PROD (branch main), STAGE (another Amplify branch) or DEV (a local build). VITE_APP_ENV=stage
// previews a STAGE build locally. See src/lib/appEnv.ts and CLAUDE.md, Environments.
// Unit tests (Vitest) always run as PROD, on any branch: the markers are tested on their own.
const appEnv = process.env.VITEST ? "prod" : appEnvFor(process.env.AWS_BRANCH, process.env.VITE_APP_ENV);
const marker = ENV_MARKERS[appEnv];
/** Icons with the environment's band (scripts/icons.mjs), e.g. `env/stage-pwa-192x192.png`. */
const icon = (file: string) => (marker ? `env/${appEnv}-${file}` : file);

/** The page shell: tab title, status bar color, favicon and iOS title carry the marker too. */
function envHtml(): Plugin {
  return {
    name: "bacuyy-env-html",
    transformIndexHtml: (html) =>
      !marker
        ? html
        : html
            .replace("<title>bacuy-y</title>", `<title>[${marker.label}] bacuy-y</title>`)
            .replace('<meta name="theme-color" content="#ffffff" />', `<meta name="theme-color" content="${marker.color}" />`)
            .replace('href="/icon.svg"', `href="/${icon("icon.svg")}"`)
            .replace('href="/apple-touch-icon-180x180.png"', `href="/${icon("apple-touch-icon-180x180.png")}"`)
            .replace('content="bacuy-y" />', `content="bacuy ${marker.label}" />`),
  };
}

export default defineConfig({
  define: { "import.meta.env.VITE_APP_ENV": JSON.stringify(appEnv) },
  plugins: [
    react(),
    envHtml(),
    VitePWA({
      // "prompt", not "autoUpdate": a silent reload could lose text still in its 300 ms
      // debounce. The app shows "new version" and saves pending text before reloading.
      registerType: "prompt",
      injectRegister: false, // registered from src/lib/pwa.ts
      manifest: {
        name: marker ? `bacuy-y ${marker.label}` : "bacuy-y",
        short_name: marker ? `bacuy ${marker.label}` : "bacuy-y",
        description: "Una página de texto donde cada renglón es una actividad. Funciona sin conexión.",
        lang: "es",
        start_url: "/",
        scope: "/",
        display: "standalone",
        background_color: "#ffffff",
        theme_color: marker?.color ?? "#ffffff",
        icons: [
          { src: icon("pwa-192x192.png"), sizes: "192x192", type: "image/png" },
          { src: icon("pwa-512x512.png"), sizes: "512x512", type: "image/png" },
          { src: icon("maskable-icon-512x512.png"), sizes: "512x512", type: "image/png", purpose: "maskable" },
        ],
      },
      workbox: {
        // The app shell and every built asset (revisioned URLs); any route → index.html.
        globPatterns: ["**/*.{js,css,html,svg,png,ico,woff2,webmanifest}"],
        navigateFallback: "/index.html",
        // First install: control the open page at once, so it works offline without a reload.
        clientsClaim: true,
        cleanupOutdatedCaches: true,
        maximumFileSizeToCacheInBytes: 5 * 1024 * 1024,
      },
    }),
  ],
  resolve: {
    alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) },
  },
  test: {
    // Test account for the gated integration tests: BACUYY_TEST_* from .env.test.local
    // (git-ignored). Only process.env in tests; never part of the app bundle (not VITE_*).
    env: loadEnv("test", process.cwd(), "BACUYY_TEST_"),
    environment: "jsdom",
    setupFiles: ["./tests/setup.ts"],
    include: ["tests/**/*.test.{ts,tsx}"],
    // The UI tests type character by character; with every jsdom file running in parallel a
    // slow machine passes 5 s, and a timed-out test's typing then leaks into the next one.
    testTimeout: 20_000,
  },
});
