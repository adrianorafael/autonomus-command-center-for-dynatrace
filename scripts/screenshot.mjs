#!/usr/bin/env node
/**
 * Screenshots ACC routes in the offline preview (demo data, no tenant).
 * Usage: node scripts/screenshot.mjs <outDir> [--base http://127.0.0.1:4173] [--routes /,/slos] [--theme dark|light] [--scale 1]
 * Needs `playwright` resolvable (no browser download when Chromium is pre-installed).
 */
import { createRequire } from "node:module";
import { mkdirSync } from "node:fs";
import { join, resolve } from "node:path";

const require = createRequire(import.meta.url);
const { chromium } = require("playwright");
const args = process.argv.slice(2);
const opt = (n, d) => { const i = args.indexOf(`--${n}`); return i >= 0 && args[i + 1] ? args[i + 1] : d; };
const outDir = resolve(args[0] && !args[0].startsWith("--") ? args[0] : "screenshots");
const base = opt("base", "http://127.0.0.1:4173");
const theme = opt("theme", "dark");
const scale = Number(opt("scale", "1"));
const routes = opt("routes", "/,/incidents,/approvals,/slos,/governance,/postmortems,/coverage,/agents,/settings,/help").split(",");
mkdirSync(outDir, { recursive: true });
const browser = await chromium.launch({ headless: true });
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, colorScheme: theme, deviceScaleFactor: scale });
let failed = 0;
for (const r of routes) {
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  await page.goto(`${base}/ui${r === "/" ? "/" : r}`, { waitUntil: "networkidle" });
  await page.waitForTimeout(2500);
  const name = (r === "/" ? "mission-control" : r.slice(1).replace(/[/:]/g, "-")) + ".png";
  await page.screenshot({ path: join(outDir, name), fullPage: args.includes("--full") });
  const text = (await page.locator("body").innerText()).trim().length;
  const ok = errors.length === 0 && text > 50;
  if (!ok) failed++;
  console.log(`${ok ? "ok  " : "FAIL"} ${r} → ${name}${errors.length ? " " + errors.join(" | ").slice(0, 300) : ""}`);
  await page.close();
}
await browser.close();
process.exit(failed ? 1 : 0);
