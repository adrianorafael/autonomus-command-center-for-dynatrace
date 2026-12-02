/**
 * Builds a blameless post-mortem draft from an incident record. The structure (timeline, decisions,
 * actions, measures) comes from the journal; the narrative summary comes from the Post-mortem
 * Agent's prompt-generative-ai step and is attached afterwards. Roles replace names.
 */
import type { Incident, Postmortem } from "./model";

const secs = (a?: string, b?: string) => (a && b ? Math.max(0, Math.round((new Date(b).getTime() - new Date(a).getTime()) / 1000)) : undefined);

export function draftPostmortem(inc: Incident, now = new Date()): Postmortem {
  const confirmed = inc.hypotheses.find((h) => h.status === "confirmed") ?? [...inc.hypotheses].sort((a, b) => b.confidence - a.confidence)[0];
  const decisions = inc.journal.filter((e) => e.kind === "decision");
  const key = new Set(["signal", "decision"]);
  return {
    id: `PM-${inc.id}`,
    incidentId: inc.id,
    title: inc.title,
    status: "draft",
    createdAt: now.toISOString(),
    createdBy: "postmortem-agent",
    summary: `${inc.title}. ${confirmed ? `Most likely cause: ${confirmed.text}` : "The cause is still open."}`,
    impact: { ...(inc.impact ?? { source: "none" }) },
    timeline: inc.journal.slice(0, 40).map((e) => ({ at: e.at, text: e.text, key: key.has(e.kind) })),
    trigger: inc.journal.find((e) => e.kind === "signal")?.text ?? "Not recorded.",
    rootCause: confirmed?.text ?? "Not determined.",
    factors: [],
    wentWell: [],
    wentWrong: [],
    lucky: [],
    actions: [],
    suggestedBizevents:
      inc.impact?.source === "bizevents"
        ? []
        : [{ name: `${(inc.services[0] ?? "service").replace(/[^a-z0-9]+/gi, ".")}.outcome`, why: "Impact could only be estimated; a business event per outcome would measure it.", source: inc.services[0] ?? "the affected service" }],
    timeToDetectSec: secs(inc.detectedAt, inc.declaredAt),
    timeToMitigateSec: secs(inc.declaredAt, inc.mitigatedAt ?? inc.resolvedAt),
    humanDecisions: decisions.length,
  };
}
