// Renders public/icon.svg to the PNG icons of the web app manifest (run: node scripts/icons.mjs).
// "maskable" icons are full-bleed with the drawing inside the 80 % safe zone.
// It also writes the STAGE and DEV variants (public/env/<env>-*): the same icon with a band
// that says the environment (src/lib/appEnv.ts; colors and labels must match ENV_MARKERS).
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { chromium } from "@playwright/test";

const ENVS = [
  { env: "stage", label: "STAGE", color: "#ea580c" },
  { env: "dev", label: "DEV", color: "#525252" },
];

const base = readFileSync("public/icon.svg", "utf8");

const text = (label, x, y, size) =>
  `<text x="${x}" y="${y}" text-anchor="middle" font-family="Arial, Helvetica, sans-serif" font-weight="800" font-size="${size}" letter-spacing="3" fill="#ffffff">${label}</text>`;

/** The icon with a band along its bottom edge, clipped to the rounded square. */
function withBand(svg, { label, color }) {
  const band = `<defs><clipPath id="env-clip"><rect width="512" height="512" rx="112"/></clipPath></defs><g clip-path="url(#env-clip)"><rect y="376" width="512" height="136" fill="${color}"/>${text(label, 256, 470, 88)}</g>`;
  return svg.replace(/<\/svg>\s*$/, `${band}</svg>\n`);
}

/** Full-bleed, drawing inside the 80 % safe zone; the band runs edge to edge, its text inside the circle. */
function maskableOf(svg, env) {
  const inner = svg.replace(/<rect[^>]*\/>/, "").replace(/^<svg[^>]*>|<\/svg>\s*$/g, "");
  const band = env ? `<rect y="352" width="512" height="80" fill="${env.color}"/>${text(env.label, 256, 414, 62)}` : "";
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512"><rect width="512" height="512" fill="#4f46e5"/><g transform="translate(51.2 51.2) scale(.8)">${inner}</g>${band}</svg>`;
}

const jobs = [];
const add = (dir, prefix, svg, env) => {
  const maskable = maskableOf(base, env);
  jobs.push(
    [`${dir}/${prefix}pwa-192x192.png`, 192, svg, true],
    [`${dir}/${prefix}pwa-512x512.png`, 512, svg, true],
    [`${dir}/${prefix}maskable-icon-512x512.png`, 512, maskable, false],
    [`${dir}/${prefix}apple-touch-icon-180x180.png`, 180, maskable, false],
  );
};
add("public", "", base);
mkdirSync("public/env", { recursive: true });
for (const e of ENVS) {
  const svg = withBand(base, e);
  writeFileSync(`public/env/${e.env}-icon.svg`, svg);
  add("public/env", `${e.env}-`, svg, e);
}

const browser = await chromium.launch();
for (const [file, size, source, transparent] of jobs) {
  const page = await browser.newPage({ viewport: { width: size, height: size } });
  await page.setContent(`<style>html,body{margin:0;background:transparent}</style><img src="data:image/svg+xml;base64,${Buffer.from(source).toString("base64")}" width="${size}" height="${size}" style="display:block">`);
  await page.screenshot({ path: file, omitBackground: transparent });
  await page.close();
  console.log(file);
}
await browser.close();
