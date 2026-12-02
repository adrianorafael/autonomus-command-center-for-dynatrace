#!/usr/bin/env node
/**
 * Installs or updates the ACC agent workflows (workflows/*.workflow.json) through the Automation API.
 * Apps may not hold automation:workflows:write, so this runs as an administrator script.
 *
 *   DT_ENVIRONMENT=https://YOUR-ENVIRONMENT.apps.dynatrace.com DT_PLATFORM_TOKEN=... node scripts/install-agents.mjs [--dry-run] [--only slo-agent]
 *
 * Token scopes: automation:workflows:read, automation:workflows:write. The token is read from the
 * environment and never printed. Matching is by exact title ("ACC · …"): existing workflows are
 * updated in place (PUT), missing ones are created (POST).
 * API: GET/POST /platform/automation/v1/workflows, PUT /platform/automation/v1/workflows/{id}.
 */
import { readdirSync, readFileSync } from "node:fs";

const args = process.argv.slice(2);
const dry = args.includes("--dry-run");
const only = args.includes("--only") ? args[args.indexOf("--only") + 1] : undefined;
const env = (process.env.DT_ENVIRONMENT ?? "").replace(/\/+$/, "");
if (!/^https:\/\//.test(env)) {
  console.error("Set DT_ENVIRONMENT=https://<tenant>.apps.dynatrace.com");
  process.exit(1);
}
const headers = { "Content-Type": "application/json", ...(process.env.DT_PLATFORM_TOKEN ? { Authorization: `Bearer ${process.env.DT_PLATFORM_TOKEN}` } : {}) };

async function call(method, path, body) {
  const res = await fetch(`${env}/platform/automation/v1${path}`, { method, headers, body: body ? JSON.stringify(body) : undefined });
  const text = await res.text();
  if (!res.ok) throw new Error(`${method} ${path} → ${res.status} ${text.slice(0, 400)}`);
  return text ? JSON.parse(text) : {};
}

const files = readdirSync("workflows").filter((f) => f.endsWith(".workflow.json") && (!only || f.startsWith(only)));
const existing = await call("GET", `/workflows?search=${encodeURIComponent("ACC ·")}&limit=100`);
for (const f of files) {
  const def = JSON.parse(readFileSync(`workflows/${f}`, "utf8"));
  const hit = existing.results?.find((w) => w.title === def.title);
  if (dry) {
    console.log(`${hit ? "update" : "create"}  ${def.title}  (${Object.keys(def.tasks).length} tasks)`);
    continue;
  }
  const r = hit ? await call("PUT", `/workflows/${hit.id}`, def) : await call("POST", "/workflows", def);
  console.log(`${hit ? "updated" : "created"}  ${def.title}  id=${r.id ?? hit?.id}`);
}
