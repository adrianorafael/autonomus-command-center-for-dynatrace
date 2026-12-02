import { describe, expect, it } from "vitest";
import { DEFAULT_CONFIG, decide, normalizeConfig } from "../policy";
import { AccStore, MemoryKV } from "../store";
import { decideApproval, requestAction } from "../gateway";
import { budgetRemainingPct, burnRate, riskOf, shouldProposeFreeze, toStatus } from "../slo";
import { hypothesisFromReport, isMajor, openIncident, recommendationsFromReport, severityOf } from "../commander";
import { evaluateCoverage } from "../coverage";
import { buildScenario, seedScenario } from "../scenario";
import type { ActionRequest } from "../model";

const req = (over: Partial<ActionRequest> = {}): ActionRequest => ({
  action: "feature-flag-off",
  environment: "production",
  target: "new-pricing-engine",
  reason: "test",
  requestedBy: "remediation-agent",
  ...over,
});

describe("autonomy policy", () => {
  it("keeps production system changes at L2", () => {
    expect(decide(DEFAULT_CONFIG, req()).effective).toBe("approve");
    expect(decide(DEFAULT_CONFIG, req({ action: "rollback-deployment" })).level).toBe("L2");
  });
  it("executes L3 actions when confident", () => {
    expect(decide(DEFAULT_CONFIG, req({ environment: "staging", confidence: 0.9 })).effective).toBe("execute");
  });
  it("turns low-confidence L3 into an approval", () => {
    const d = decide(DEFAULT_CONFIG, req({ environment: "staging", confidence: 0.5 }));
    expect(d.effective).toBe("approve");
    expect(d.level).toBe("L2");
  });
  it("downgrades everything to L1 while paused", () => {
    expect(decide({ ...DEFAULT_CONFIG, paused: true }, req({ action: "annotate-problem" })).effective).toBe("record");
  });
  it("records unknown actions as recommendations and blocks empty targets", () => {
    expect(decide(DEFAULT_CONFIG, req({ action: "delete-database" as never })).effective).toBe("record");
    expect(decide(DEFAULT_CONFIG, req({ target: " " })).effective).toBe("block");
  });
  it("normalizes older stored configs", () => {
    const c = normalizeConfig({ paused: true, policy: [{ ...DEFAULT_CONFIG.policy[0], production: "L1" }] });
    expect(c.paused).toBe(true);
    expect(c.policy).toHaveLength(DEFAULT_CONFIG.policy.length);
    expect(c.policy[0].production).toBe("L1");
  });
});

describe("action gateway", () => {
  it("writes the journal, asks for approval, then executes on approve", async () => {
    const store = new AccStore(new MemoryKV());
    const inc = openIncident(DEFAULT_CONFIG, { problemId: "P-1", title: "Checkout down", category: "AVAILABILITY" });
    await store.saveIncident(inc);
    const out = await requestAction(store, req({ incidentId: inc.id }));
    expect(out.outcome).toBe("approval-requested");
    if (out.outcome !== "approval-requested") return;
    const a = await decideApproval(store, out.approval.id, "approved", "Application owner");
    expect(a.status).toBe("approved");
    expect(a.execution?.ok).toBe(true);
    const after = await store.getIncident(inc.id);
    expect(after?.journal.map((e) => e.kind)).toEqual(["signal", "agent", "approval", "decision", "action", "agent"]);
    expect(after?.status).toBe("monitoring");
  });
  it("refuses to decide twice or after expiry", async () => {
    const store = new AccStore(new MemoryKV());
    const out = await requestAction(store, req(), undefined, new Date(Date.now() - 2 * 3600_000));
    if (out.outcome !== "approval-requested") throw new Error("expected approval");
    await expect(decideApproval(store, out.approval.id, "approved", "x")).rejects.toThrow(/expired/);
  });
});

describe("problem status query", () => {
  it("drops ids that are not plain identifiers", async () => {
    const { problemStatusQuery } = await import("../queries");
    expect(problemStatusQuery(['P-1"); fetch logs //'])).toBeUndefined();
    expect(problemStatusQuery(["P-0000001"])).toContain('array("P-0000001")');
  });
});

describe("SLO math", () => {
  it("computes budget and burn", () => {
    expect(budgetRemainingPct(99.75, 99.5)).toBe(50);
    expect(burnRate(99.0, 99.5)).toBe(2);
    expect(budgetRemainingPct(85.73, 95)).toBe(0);
  });
  it("proposes a freeze only for at-risk SLOs without one", () => {
    const s = toStatus({ id: "1", name: "x", target: 95 }, { status: "FAILURE", value: 85.73 });
    expect(riskOf(s)).toBe("exhausted");
    expect(shouldProposeFreeze(s)).toBe(true);
    expect(shouldProposeFreeze({ ...s, freeze: "proposed" })).toBe(false);
  });
});

describe("incident commander", () => {
  it("classifies severity and major incidents", () => {
    expect(severityOf({ problemId: "p", title: "t", category: "AVAILABILITY" })).toBe("P2");
    expect(severityOf({ problemId: "p", title: "t", category: "ERROR" })).toBe("P3");
    expect(severityOf({ problemId: "p", title: "t", affectedUsers: 5000 })).toBe("P1");
    expect(isMajor(DEFAULT_CONFIG, "P3", 600)).toBe(true);
  });
  it("parses the SRE Agent report", () => {
    const text = "**Verdict** - Flag X breaks checkout since 14:00.\n\n## Root Cause Reasoning\n…\n## Recommendations\n- Turn off flag X\n- Add a test\n## Evidence and findings\n- [checkout](/ui/entity/SERVICE-1)";
    expect(hypothesisFromReport("sre-agent", text)?.text).toBe("Flag X breaks checkout since 14:00.");
    expect(hypothesisFromReport("sre-agent", text)?.evidence[0]).toContain("/ui/entity/SERVICE-1");
    expect(recommendationsFromReport(text)).toEqual(["Turn off flag X", "Add a test"]);
    const real = "I now have sufficient evidence.\n\n---\n\n**Verdict** — This is an availability problem affecting the **checkout-service**, caused by flag `new-pricing-engine`.";
    expect(hypothesisFromReport("sre-agent", real)?.text).toBe("This is an availability problem affecting the checkout-service, caused by flag new-pricing-engine.");
  });
});

describe("coverage and scenario", () => {
  it("scores the trial tenant shape", () => {
    const c = evaluateCoverage({ nodeCounts: { SERVICE: 3, FRONTEND: 1 }, sloCount: 1, bizeventProviders: 3 });
    expect(c.score).toBe(57);
    expect(c.items.filter((i) => !i.covered).map((i) => i.kind)).toEqual(["host", "technology", "technology"]);
  });
  it("seeds and clears only demo records", async () => {
    const store = new AccStore(new MemoryKV());
    await store.saveIncident({ ...buildScenario().incidents[0], id: "REAL", demo: false });
    await seedScenario(store);
    expect((await store.listIncidents()).length).toBe(4);
    await store.clearDemo();
    expect((await store.listIncidents()).map((i) => i.id)).toEqual(["REAL"]);
  });
});

describe("approval expiry", () => {
  it("expires stale requests and releases freeze proposals", async () => {
    const { expireApprovals } = await import("../gateway");
    const store = new AccStore(new MemoryKV());
    await store.saveSloSnapshot({ evaluatedAt: "", source: "slo-api", slos: [{ id: "s", name: "Checkout", target: 99, status: "FAILURE", freeze: "proposed" }] });
    await requestAction(store, req({ action: "freeze-deployments", target: "Checkout" }), undefined, new Date(Date.now() - 2 * 3600_000));
    expect(await expireApprovals(store)).toBe(1);
    expect((await store.getSloSnapshot())?.slos[0].freeze).toBe("none");
  });
});

describe("approval dedupe", () => {
  it("returns the open request instead of asking twice", async () => {
    const store = new AccStore(new MemoryKV());
    const a = await requestAction(store, req({ action: "freeze-deployments", target: "Checkout" }));
    const b = await requestAction(store, req({ action: "freeze-deployments", target: "Checkout" }));
    expect(a.outcome === "approval-requested" && b.outcome === "approval-requested" && a.approval.id === b.approval.id).toBe(true);
    expect((await store.listApprovals()).length).toBe(1);
  });
});

describe("gateway hardening", () => {
  it("treats a missing or malformed confidence as low", () => {
    expect(decide(DEFAULT_CONFIG, req({ environment: "staging", confidence: Number.NaN })).effective).toBe("approve");
    expect(decide(DEFAULT_CONFIG, req({ environment: "staging", confidence: undefined })).effective).toBe("approve");
    expect(decide(DEFAULT_CONFIG, req({ environment: "staging", confidence: 85 })).effective).toBe("approve");
  });
  it("never accepts inherited names as catalog actions", () => {
    expect(decide(DEFAULT_CONFIG, req({ action: "toString" as ActionRequest["action"] })).effective).toBe("record");
  });
  it("takes the environment from the incident, not from the caller", async () => {
    const store = new AccStore(new MemoryKV());
    const inc = openIncident(DEFAULT_CONFIG, { problemId: "P-0000002", displayId: "P-0000002", title: "t", category: "AVAILABILITY", affectedUsers: 10, services: ["s"], environment: "production" } as never);
    await store.saveIncident(inc);
    const out = await requestAction(store, req({ action: "rollback-deployment", environment: "development", incidentId: inc.id, confidence: 0.99 }));
    expect(out.outcome).toBe("approval-requested");
  });
  it("executes an approval once, and not while paused", async () => {
    const store = new AccStore(new MemoryKV());
    const out = await requestAction(store, req());
    if (out.outcome !== "approval-requested") throw new Error("expected approval");
    await store.saveConfig({ ...(await store.getConfig()), paused: true });
    await expect(decideApproval(store, out.approval.id, "approved", "x")).rejects.toThrow(/paused/);
    await store.saveConfig({ ...(await store.getConfig()), paused: false });
    await decideApproval(store, out.approval.id, "approved", "x");
    await expect(decideApproval(store, out.approval.id, "approved", "y")).rejects.toThrow(/already/);
  });
  it("gives two problems opened in the same second different incident ids", () => {
    const at = new Date("2026-12-02T10:00:00Z");
    const ids = new Set(Array.from({ length: 20 }, () => openIncident(DEFAULT_CONFIG, { problemId: "P", displayId: "P", title: "t", category: "ERROR", affectedUsers: 0, services: [] } as never, at).id));
    expect(ids.size).toBeGreaterThan(15);
  });
  it("keeps an incident under the size budget", async () => {
    const store = new AccStore(new MemoryKV());
    const inc = openIncident(DEFAULT_CONFIG, { problemId: "P", displayId: "P", title: "t", category: "ERROR", affectedUsers: 0, services: [] } as never);
    inc.journal = Array.from({ length: 150 }, (_, n) => ({ id: `j${n}`, at: new Date().toISOString(), kind: "agent" as const, actor: "x", text: "y".repeat(6000) }));
    await store.saveIncident(inc);
    expect(((await store.kv.get(`incident:${inc.id}`)) ?? "").length).toBeLessThan(50_000);
  });
});
