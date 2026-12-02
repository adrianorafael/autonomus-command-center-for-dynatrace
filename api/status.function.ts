/**
 * App function "status": health probe and a summary of ACC state (counts and last agent runs, no record content).
 * Used by the README's verification step and by the install checks.
 */
import { AccStore } from "../ui/app/core/store";
import { AppStateKV } from "../ui/app/core/appStateKV";

export default async () => {
  const store = new AccStore(new AppStateKV());
  const [incidents, approvals, postmortems, slo, coverage, heartbeats, config] = await Promise.all([
    store.listIncidents(),
    store.listApprovals(),
    store.listPostmortems(),
    store.getSloSnapshot(),
    store.getCoverageSnapshot(),
    store.getHeartbeats(),
    store.getConfig(),
  ]);
  return {
    app: "autonomous-command-center",
    time: new Date().toISOString(),
    paused: config.paused,
    incidents: { total: incidents.length, open: incidents.filter((i) => i.status !== "resolved" && i.status !== "closed").length, demo: incidents.filter((i) => i.demo).length },
    approvals: { pending: approvals.filter((a) => a.status === "pending").length, total: approvals.length },
    postmortems: postmortems.length,
    slo: slo ? { evaluatedAt: slo.evaluatedAt, source: slo.source, count: slo.slos.length, explained: !!slo.summary } : null,
    coverage: coverage ? { evaluatedAt: coverage.evaluatedAt, source: coverage.source, score: coverage.score, summarized: !!coverage.summary } : null,
    agents: Object.values(heartbeats).map((h) => ({ id: h.id, lastRunAt: h.lastRunAt, lastOutcome: h.lastOutcome })),
  };
};
