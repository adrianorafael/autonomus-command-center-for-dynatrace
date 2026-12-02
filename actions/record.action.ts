/**
 * Custom workflow action "Record to ACC". The agents' memory: every agent workflow calls it to
 * write what it observed, concluded or decided into the incident journal (App State).
 *
 * ops:
 *  - open-incident  { problemId, displayId, title, category, affectedUsers, services? }
 *                   → { incidentId, severity, major, existing }
 *  - add-finding    { incidentId, agent, text, confidence? } → { hypothesis, recommendations }
 *  - set-status     { incidentId, status, note? }
 *  - attach-summary { target: "slo" | "coverage" | "postmortem" | "incident", incidentId?, postmortemId?, text }
 *  - heartbeat      { agent, outcome, message? }
 */
import { AccStore } from "../ui/app/core/store";
import { AppStateKV } from "../ui/app/core/appStateKV";
import { advance, hypothesisFromReport, openIncident, recommendationsFromReport } from "../ui/app/core/commander";
import type { AgentId, IncidentStatus } from "../ui/app/core/model";
import { newId } from "../ui/app/core/store";

export interface RecordInput {
  op: "open-incident" | "add-finding" | "set-status" | "attach-summary" | "heartbeat";
  problemId?: string;
  displayId?: string;
  title?: string;
  category?: string;
  affectedUsers?: number | string;
  services?: string[];
  startedAt?: string;
  incidentId?: string;
  postmortemId?: string;
  agent?: string;
  text?: string;
  confidence?: number | string;
  status?: IncidentStatus;
  note?: string;
  target?: "slo" | "coverage" | "postmortem" | "incident";
  outcome?: "success" | "error" | "skipped";
  message?: string;
}

const num = (v: unknown) => (v === undefined || v === null || v === "" ? undefined : Number(v));

export default async (input: RecordInput) => {
  const store = new AccStore(new AppStateKV());
  const now = new Date();
  switch (input?.op) {
    case "open-incident": {
      if (!input.problemId) throw new Error("problemId is required");
      const existing = await store.findIncidentByProblem(input.problemId);
      if (existing) return { incidentId: existing.id, severity: existing.severity, major: existing.major, existing: true };
      const config = await store.getConfig();
      const inc = openIncident(config, {
        problemId: input.problemId,
        displayId: input.displayId,
        title: input.title ?? input.problemId,
        category: input.category,
        affectedUsers: num(input.affectedUsers),
        services: input.services,
        startedAt: input.startedAt && !Number.isNaN(Date.parse(input.startedAt)) ? new Date(input.startedAt).toISOString() : undefined,
      });
      await store.saveIncident(inc);
      await store.beat("incident-commander", { lastRunAt: now.toISOString(), lastOutcome: "success", lastMessage: `Opened ${inc.id} (${inc.severity})` });
      return { incidentId: inc.id, severity: inc.severity, major: inc.major, existing: false };
    }
    case "add-finding": {
      const inc = input.incidentId ? await store.getIncident(input.incidentId) : undefined;
      if (!inc) throw new Error(`Incident ${input.incidentId} not found`);
      const agent = input.agent ?? "sre-agent";
      const h = hypothesisFromReport(agent, input.text ?? "", num(input.confidence) ?? 0.75);
      const recs = recommendationsFromReport(input.text ?? "");
      if (h) inc.hypotheses = [...inc.hypotheses, h];
      inc.agents = inc.agents.map((a) => (a.id === agent ? { ...a, state: "done", note: h ? `Verdict, confidence ${h.confidence}` : "No verdict" } : a));
      inc.journal.push({ id: newId("j", now), at: now.toISOString(), kind: "hypothesis", actor: agent, confidence: h?.confidence, text: h ? `Verdict: ${h.text}` : "Agent returned no verdict." });
      for (const r of recs) inc.journal.push({ id: newId("j", now), at: now.toISOString(), kind: "agent", actor: agent, level: "L1", text: `Recommends: ${r}` });
      if (inc.status === "declared") inc.status = "investigating";
      await store.saveIncident(inc);
      return { hypothesis: h?.text ?? "", recommendations: recs };
    }
    case "set-status": {
      const inc = input.incidentId ? await store.getIncident(input.incidentId) : undefined;
      if (!inc || !input.status) throw new Error("incidentId and status are required");
      await store.saveIncident(advance(inc, input.status, input.agent ?? "incident-commander", input.note));
      return { ok: true };
    }
    case "attach-summary": {
      const text = (input.text ?? "").slice(0, 6000);
      if (input.target === "slo") {
        const s = await store.getSloSnapshot();
        if (s) await store.saveSloSnapshot({ ...s, summary: text });
      } else if (input.target === "coverage") {
        const s = await store.getCoverageSnapshot();
        if (s) await store.saveCoverageSnapshot({ ...s, summary: text });
      } else if (input.target === "postmortem" && input.postmortemId) {
        const p = await store.getPostmortem(input.postmortemId);
        if (p) await store.savePostmortem({ ...p, summary: text || p.summary });
      } else if (input.target === "incident" && input.incidentId) {
        await store.appendJournal(input.incidentId, [{ id: newId("j", now), at: now.toISOString(), kind: "comms", actor: input.agent ?? "incident-commander", text }]);
      }
      return { ok: true };
    }
    case "heartbeat": {
      await store.beat((input.agent ?? "incident-commander") as AgentId, { lastRunAt: now.toISOString(), lastOutcome: input.outcome ?? "success", lastMessage: (input.message ?? "").slice(0, 200) });
      return { ok: true };
    }
    default:
      throw new Error(`Unknown op ${String(input?.op)}`);
  }
};
