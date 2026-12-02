/**
 * Incident Commander logic: turns a Dynatrace problem into an ACC incident, records agent findings,
 * and moves the incident through its states. Used by the "Record to ACC" workflow action that the
 * Incident Commander Agent workflow calls. The SRE Agent itself is the Dynatrace template
 * (run-agent, dt-system-incident-agent): ACC orchestrates it and never re-implements it.
 */
import type { AccConfig, Hypothesis, Incident, IncidentStatus, JournalEntry, Lens, Severity } from "./model";
import { newId } from "./store";

export interface ProblemInput {
  problemId: string; // event.id
  displayId?: string;
  title: string;
  category?: string; // event.category
  affectedUsers?: number;
  services?: string[];
  startedAt?: string;
}

/** Severity heuristic from the Davis category and user impact (documented in specs/acc-core.md). */
export function severityOf(p: ProblemInput): Severity {
  const users = p.affectedUsers ?? 0;
  const cat = (p.category ?? "").toUpperCase();
  if (users >= 1000) return "P1";
  if (cat === "AVAILABILITY") return "P2";
  if (cat === "ERROR") return users >= 100 ? "P2" : "P3";
  if (cat === "SLOWDOWN") return users >= 100 ? "P3" : "P4";
  if (cat === "RESOURCE_CONTENTION") return "P4";
  return "P5";
}

export function lensOf(p: ProblemInput): Lens {
  const t = `${p.title} ${p.category ?? ""}`.toLowerCase();
  if (/(attack|vulnerab|threat|intrusion|security|malware|exploit)/.test(t)) return "SOC";
  if (/(order|checkout|payment|revenue|conversion|cart|bizevent)/.test(t)) return "BOC";
  return "NOC";
}

export function isMajor(config: AccConfig, sev: Severity, users = 0): boolean {
  return config.majorIncident.severities.includes(sev) || users >= config.majorIncident.minAffectedUsers;
}

const j = (e: Omit<JournalEntry, "id" | "at">, at = new Date()): JournalEntry => ({ id: newId("j", at), at: at.toISOString(), ...e });

export function incidentId(now = new Date()): string {
  const d = now.toISOString().slice(0, 10).replace(/-/g, "");
  // Seconds of the day plus a random suffix: two problems opened in the same second never share a key.
  const sec = String(now.getUTCHours() * 3600 + now.getUTCMinutes() * 60 + now.getUTCSeconds()).padStart(5, "0");
  return `ACC-${d}-${sec}${Math.random().toString(36).slice(2).padEnd(3, "0").slice(0, 3).toUpperCase()}`;
}

export function openIncident(config: AccConfig, p: ProblemInput, now = new Date()): Incident {
  const severity = severityOf(p);
  const major = isMajor(config, severity, p.affectedUsers);
  return {
    id: incidentId(now),
    problemId: p.problemId,
    displayId: p.displayId,
    title: p.title,
    severity,
    lens: lensOf(p),
    status: "declared",
    major,
    services: p.services ?? [],
    environment: "production",
    declaredAt: now.toISOString(),
    detectedAt: p.startedAt,
    commander: "incident-commander",
    hypotheses: [],
    agents: [
      { id: "incident-commander", state: "working" },
      { id: "sre-agent", state: major ? "working" : "idle" },
      { id: "governance-agent", state: "working" },
    ],
    itsm: { system: config.itsm },
    journal: [
      j({ kind: "signal", actor: "dynatrace", ref: p.displayId ?? p.problemId, text: `Problem detected: ${p.title}` }, now),
      j(
        {
          kind: "agent",
          actor: "incident-commander",
          level: "L3",
          text: `${major ? "Major incident declared" : "Incident opened"} as ${severity} (${lensOf(p)} lens).${major ? " Investigation agents dispatched." : ""}`,
        },
        now,
      ),
    ],
  };
}

/**
 * Parses the SRE Agent report (markdown that starts with **Verdict**) into a hypothesis.
 * The template documents only a `text` result, so ACC treats the structure as best effort
 * (premise P3) and keeps the full text in the journal either way.
 */
export function hypothesisFromReport(agent: string, text: string, confidence = 0.75): Hypothesis | undefined {
  const t = (text ?? "").trim();
  if (!t) return undefined;
  const raw = /\*\*Verdict\*\*\s*[-–—:]?\s*([^\n]+)/i.exec(t)?.[1] ?? t.split("\n")[0];
  const verdict = raw.replace(/\*\*|__|`/g, "").replace(/^[-–—:\s]+/, "").trim().slice(0, 400);
  const evidence = [...t.matchAll(/\[([^\]]+)\]\((\/ui\/[^)]+)\)/g)].slice(0, 8).map((m) => `${m[1]} → ${m[2]}`);
  return { id: newId("h"), agent, text: verdict, confidence, status: "open", evidence };
}

export function recommendationsFromReport(text: string): string[] {
  const sec = /##\s*Recommendations\s*\n([\s\S]*?)(\n##\s|$)/i.exec(text ?? "")?.[1] ?? "";
  return sec
    .split("\n")
    .map((l) => l.replace(/^\s*([-*]|\d+\.)\s*/, "").trim())
    .filter((l) => l.length > 3)
    .slice(0, 6);
}

const ORDER: IncidentStatus[] = ["declared", "investigating", "mitigating", "monitoring", "resolved", "closed"];

export function advance(inc: Incident, to: IncidentStatus, actor: string, note?: string, now = new Date()): Incident {
  if (ORDER.indexOf(to) < ORDER.indexOf(inc.status) && to !== "investigating") return inc;
  const stamp: Partial<Incident> =
    to === "mitigating" ? {} : to === "monitoring" ? { mitigatedAt: inc.mitigatedAt ?? now.toISOString() } : to === "resolved" ? { resolvedAt: now.toISOString() } : to === "closed" ? { closedAt: now.toISOString() } : {};
  return {
    ...inc,
    ...stamp,
    status: to,
    journal: [...inc.journal, j({ kind: "agent", actor, text: `Status → ${to}.${note ? ` ${note}` : ""}` }, now)],
  };
}

export const STATUS_TEXT: Record<IncidentStatus, string> = {
  declared: "Declared",
  investigating: "Investigating",
  mitigating: "Mitigating",
  monitoring: "Monitoring recovery",
  resolved: "Resolved",
  closed: "Closed",
};
