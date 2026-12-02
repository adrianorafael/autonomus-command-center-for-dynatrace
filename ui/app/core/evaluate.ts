/**
 * Server-side agent steps shared by the workflow actions: SLO evaluation, coverage scan,
 * governance sync and post-mortem context. Each returns a compact result the next workflow task
 * (a Dynatrace Intelligence prompt) can read with result("task")[...].
 */
import { serviceLevelObjectivesClient, serviceLevelObjectivesEvaluationClient } from "@dynatrace-sdk/client-service-level-objectives";
import { evaluateCoverage } from "./coverage";
import { expireApprovals, requestAction, withdrawApprovals } from "./gateway";
import type { SloStatus } from "./model";
import { draftPostmortem } from "./postmortem";
import { problemStatusQuery, Q_BIZEVENT_PROVIDERS, Q_NODE_COUNTS } from "./queries";
import { advance } from "./commander";
import { runQuery } from "./grail";
import { riskOf, shouldProposeFreeze, toStatus } from "./slo";
import { AccStore } from "./store";

interface SloLike {
  id?: string;
  name?: string;
  criteria?: { target?: number; warning?: number }[];
  tags?: string[];
}

export async function evaluateSlos(store: AccStore) {
  const list = await serviceLevelObjectivesClient.getSlos({});
  const slos = (list.slos ?? []) as SloLike[];
  const prev = await store.getSloSnapshot();
  const out: SloStatus[] = [];
  for (const s of slos.slice(0, 25)) {
    if (!s.id) continue;
    const target = s.criteria?.[0]?.target ?? 99;
    let ev: { status?: SloStatus["status"]; value?: number; errorBudget?: number; message?: string } | undefined;
    try {
      let r = await serviceLevelObjectivesEvaluationClient.startSloEvaluation({ body: { id: s.id, requestTimeoutMilliseconds: 8000 } });
      for (let i = 0; i < 5 && !r.evaluationResults && r.evaluationToken; i++) {
        r = await serviceLevelObjectivesEvaluationClient.pollSloEvaluation({ evaluationToken: r.evaluationToken, requestTimeoutMilliseconds: 5000 });
      }
      ev = r.evaluationResults?.[0];
    } catch (e) {
      ev = { status: "ERROR", message: e instanceof Error ? e.message : String(e) };
    }
    const owner = s.tags?.find((t) => t.startsWith("owner:"))?.slice(6);
    const st = toStatus({ id: s.id, name: s.name ?? s.id, target, warning: s.criteria?.[0]?.warning, owner }, ev);
    st.freeze = prev?.source === "slo-api" ? prev.slos.find((p) => p.id === s.id)?.freeze ?? "none" : "none";
    out.push(st);
  }
  const atRisk = out.filter(shouldProposeFreeze);
  for (const s of atRisk) {
    const r = await requestAction(store, {
      action: "freeze-deployments",
      environment: "production",
      target: s.name,
      reason: `Error budget ${s.budgetRemainingPct ?? "?"}% left, burn rate ${s.burnRate ?? "?"}.`,
      requestedBy: "slo-agent",
      confidence: 0.85,
    });
    // Only a real approval request marks the SLO; a pause or an L1 rule leaves it free to propose again.
    if (r.outcome === "approval-requested") s.freeze = "proposed";
  }
  // A freeze decided while this run was evaluating wins over this run's stale view.
  const latest = await store.getSloSnapshot();
  for (const s of out) {
    const was = prev?.slos.find((p) => p.id === s.id)?.freeze;
    const nowF = latest?.slos.find((p) => p.id === s.id)?.freeze;
    if (nowF && nowF !== was) s.freeze = nowF;
  }
  await store.saveSloSnapshot({ evaluatedAt: new Date().toISOString(), slos: out, source: "slo-api" });
  return {
    evaluated: out.length,
    atRisk: atRisk.length,
    summary: out.map((s) => `${s.name}: ${s.value ?? "n/a"}% vs target ${s.target}%, budget left ${s.budgetRemainingPct ?? "n/a"}%, burn ${s.burnRate ?? "n/a"}, risk ${riskOf(s)}`).join("\n") || "No SLO defined.",
  };
}

export async function scanCoverage(store: AccStore) {
  const nodes = await runQuery(Q_NODE_COUNTS);
  const prov = await runQuery(Q_BIZEVENT_PROVIDERS);
  const slos = await serviceLevelObjectivesClient.getSlos({});
  const nodeCounts: Record<string, number> = {};
  for (const r of nodes) nodeCounts[String(r.type)] = Number(r.n ?? 0);
  const snap = evaluateCoverage({ nodeCounts, sloCount: slos.slos?.length ?? 0, bizeventProviders: Number(prov[0]?.providers ?? 0) });
  await store.saveCoverageSnapshot(snap);
  const gaps = snap.items.filter((i) => !i.covered);
  return { score: snap.score, gaps: gaps.length, summary: gaps.map((g) => `${g.scope}: ${g.gap} → ${g.recommendation}`).join("\n") || "No gap found." };
}

/** Governance sync: every open incident gets an ITSM incident; resolved ones are noted. Simulated numbers when ITSM is "none" or not connected. */
export async function syncGovernance(store: AccStore) {
  const config = await store.getConfig();
  let created = 0;
  for (const inc of await store.listIncidents()) {
    if (inc.itsm.incident || inc.status === "closed") continue;
    const outcome = await requestAction(store, {
      incidentId: inc.id,
      action: "itsm-create-incident",
      environment: inc.environment,
      target: `${config.itsm} incident for ${inc.id}`,
      reason: "Every ACC incident has an official ITSM record.",
      requestedBy: "governance-agent",
      confidence: 1, // a deterministic bookkeeping step, not a guess
    });
    if (outcome.outcome === "executed") {
      // Patch only the ITSM reference on a fresh read: other runs may have changed the incident meanwhile.
      const done = await store.updateIncident(inc.id, (fresh) => {
        fresh.itsm = { ...fresh.itsm, system: config.itsm, incident: fresh.itsm.incident ?? `SIM-INC-${inc.id.slice(-5)}`, lastSyncAt: new Date().toISOString() };
      });
      if (done) created++;
    }
  }
  // Resolve incidents whose Dynatrace problem closed (demo incidents have no real problem and are skipped).
  let resolved = 0;
  const open = (await store.listIncidents()).filter((i) => !i.demo && i.problemId && i.status !== "resolved" && i.status !== "closed");
  const q = problemStatusQuery(open.map((i) => i.problemId as string));
  if (q) {
    const rows = await runQuery(q);
    const closed = new Set(rows.filter((r) => r["event.status"] === "CLOSED").map((r) => String(r["event.id"])));
    for (const inc of open) {
      if (!inc.problemId || !closed.has(inc.problemId)) continue;
      let changed = false;
      await store.updateIncident(inc.id, (fresh) => {
        changed = false;
        if (fresh.status === "resolved" || fresh.status === "closed") return; // another run got there first
        const done = advance(fresh, "resolved", "governance-agent", "Dynatrace closed the problem; the ITSM incident is resolved with it.");
        done.agents = done.agents.map((x) => (x.state === "working" || x.state === "waiting" ? { ...x, state: "done" } : x));
        changed = true;
        return done;
      });
      if (changed) {
        resolved++;
        await withdrawApprovals(store, inc.id, "resolved");
      }
    }
  }
  const expired = await expireApprovals(store);
  return { created, resolved, expired };
}

/** Finds the oldest resolved incident without a post-mortem, saves a structural draft and returns its journal as context. */
export async function postmortemContext(store: AccStore) {
  const incidents = await store.listIncidents();
  const pending = incidents.filter((i) => (i.status === "resolved" || i.status === "closed") && !i.postmortemId).reverse()[0];
  if (!pending) return { incidentId: "", context: "" };
  const pm = draftPostmortem(pending);
  // Link the draft on a fresh read (patch only postmortemId); a concurrent run that linked one first wins.
  let taken = false;
  await store.updateIncident(pending.id, (fresh) => {
    taken = !!fresh.postmortemId && fresh.postmortemId !== pm.id;
    if (!taken) fresh.postmortemId = pm.id;
  });
  if (taken) return { incidentId: "", context: "" };
  await store.savePostmortem(pm);
  // Computed facts first: the model should quote durations, not derive them from timestamps.
  const mins = (from?: string, to?: string) => (from && to ? `${Math.max(0, Math.round((new Date(to).getTime() - new Date(from).getTime()) / 60000))} minutes` : "unknown");
  const facts = [
    `FACTS (use these numbers exactly):`,
    `Incident ${pending.id}, severity ${pending.severity}, lens ${pending.lens}, title "${pending.title}".`,
    `Declared ${pending.declaredAt}; resolved ${pending.resolvedAt ?? "not yet"}; duration ${mins(pending.declaredAt, pending.resolvedAt)}; time to mitigate ${mins(pending.declaredAt, pending.mitigatedAt ?? pending.resolvedAt)}.`,
    `Human decisions: ${pm.humanDecisions}. Business impact source: ${pm.impact.source}.`,
    `JOURNAL:`,
  ].join("\n");
  const context = `${facts}\n${pending.journal.map((e) => `${e.at} [${e.kind}] ${e.actor}: ${e.text}`).join("\n")}`.slice(0, 12000);
  return { incidentId: pending.id, postmortemId: pm.id, context };
}
