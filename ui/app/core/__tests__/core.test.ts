import { describe, expect, it } from "vitest";
import { DEFAULT_CONFIG, decide, normalizeConfig } from "../policy";
import { AccStore, JOURNAL_CAP, MemoryKV } from "../store";
import { decideApproval, requestAction, withdrawApprovals } from "../gateway";
import { budgetRemainingPct, burnRate, riskOf, shouldProposeFreeze, toStatus } from "../slo";
import { advance, hypothesisFromReport, isMajor, openIncident, recommendationsFromReport, severityOf } from "../commander";
import { evaluateCoverage } from "../coverage";
import { buildScenario, seedScenario } from "../scenario";
import type { ActionRequest, JournalEntry } from "../model";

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
    inc.journal = Array.from({ length: 150 }, (_, n) => ({ id: `j${n}`, at: new Date(Date.now() + n).toISOString(), kind: "agent" as const, actor: "x", text: "y".repeat(6000) }));
    await store.saveIncident(inc);
    // The journal lives in its own keys: the budget covers the body and every journal key together.
    const keys = [...(await store.kv.list(`incident:${inc.id}`)), ...(await store.kv.list(`journal:${inc.id}:`))];
    expect(keys.reduce((n, r) => n + r.key.length + r.value.length, 0)).toBeLessThan(50_000);
    const back = await store.getIncident(inc.id);
    expect(back!.journal.length).toBeGreaterThanOrEqual(10);
    expect(back!.journal.at(-1)!.id).toBe("j149");
  });
});

/** App State as seen on a tenant: once armed, the first read of a key after a write returns its previous value. */
class StaleKV extends MemoryKV {
  armed = false;
  private prev = new Map<string, string | undefined>();
  override async set(key: string, value: string) {
    if (this.armed) this.prev.set(key, await super.get(key));
    return super.set(key, value);
  }
  override async get(key: string) {
    if (this.armed && this.prev.has(key)) {
      const v = this.prev.get(key);
      this.prev.delete(key);
      return v;
    }
    return super.get(key);
  }
}

describe("concurrent writers (App State has no compare-and-set)", () => {
  const problem = { problemId: "P-9", displayId: "P-9", title: "t", category: "ERROR", affectedUsers: 0, services: [] } as never;
  const je = (n: number, at = new Date(Date.UTC(2026, 11, 2, 10, 0, 0, n)).toISOString()): JournalEntry => ({ id: `j-${String(n).padStart(4, "0")}`, at, kind: "agent", actor: "x", text: `entry ${n}` });

  it("loses no journal entry when many runs append at once", async () => {
    const store = new AccStore(new MemoryKV());
    const inc = openIncident(DEFAULT_CONFIG, problem);
    await store.saveIncident(inc);
    await Promise.all(Array.from({ length: 60 }, (_, n) => store.appendJournal(inc.id, [je(n)])));
    const back = await store.getIncident(inc.id);
    expect(back!.journal.length).toBe(62);
    for (let n = 0; n < 60; n++) expect(back!.journal.some((e) => e.id === je(n).id)).toBe(true);
    // In write order for the UI: the two opening entries, then the appends.
    expect(back!.journal.slice(2).map((e) => e.id)).toEqual(Array.from({ length: 60 }, (_, n) => je(n).id));
  });

  it("keeps the newest 150 entries under concurrent appends and prunes the rest from App State", async () => {
    const store = new AccStore(new MemoryKV());
    const inc = openIncident(DEFAULT_CONFIG, problem, new Date("2026-12-02T09:00:00Z"));
    await store.saveIncident(inc);
    await Promise.all(Array.from({ length: 220 }, (_, n) => store.appendJournal(inc.id, [je(n)])));
    const back = await store.getIncident(inc.id);
    expect(back!.journal.length).toBe(JOURNAL_CAP);
    expect(back!.journal[0].id).toBe(je(220 - JOURNAL_CAP).id);
    expect(back!.journal.at(-1)!.id).toBe(je(219).id);
    expect((await store.kv.list(`journal:${inc.id}:`)).length).toBe(JOURNAL_CAP);
    expect((await store.listIncidents())[0].journal.length).toBe(JOURNAL_CAP);
  });

  it("keeps both changes when two runs update different fields and a third appends", async () => {
    const store = new AccStore(new MemoryKV());
    const inc = openIncident(DEFAULT_CONFIG, problem);
    await store.saveIncident(inc);
    await Promise.all([
      store.updateIncident(inc.id, (i) => {
        i.itsm = { ...i.itsm, incident: "SIM-INC-1" };
      }),
      store.updateIncident(inc.id, (i) => advance(i, "resolved", "governance-agent")),
      store.appendJournal(inc.id, [je(1)]),
      store.updateIncident(inc.id, (i) => {
        i.postmortemId = "PM-1";
      }),
    ]);
    const back = await store.getIncident(inc.id);
    expect(back!.itsm.incident).toBe("SIM-INC-1");
    expect(back!.status).toBe("resolved");
    expect(back!.postmortemId).toBe("PM-1");
    expect(back!.journal.some((e) => e.id === je(1).id)).toBe(true);
    expect(back!.journal.filter((e) => e.text.startsWith("Status → resolved")).length).toBe(1);
  });

  it("still reads and migrates an incident stored with an inline journal", async () => {
    const store = new AccStore(new MemoryKV());
    const inc = openIncident(DEFAULT_CONFIG, problem, new Date("2026-12-02T09:00:00Z"));
    await store.kv.set(`incident:${inc.id}`, JSON.stringify(inc)); // as written by 0.3.5
    expect((await store.getIncident(inc.id))!.journal.map((e) => e.id)).toEqual(inc.journal.map((e) => e.id));
    await store.appendJournal(inc.id, [je(1)]);
    expect((await store.listIncidents())[0].journal.length).toBe(3);
    await store.updateIncident(inc.id, (i) => {
      i.itsm = { ...i.itsm, incident: "SIM-INC-2" };
    });
    expect(JSON.parse((await store.kv.get(`incident:${inc.id}`))!).journal).toEqual([]);
    expect((await store.getIncident(inc.id))!.journal.map((e) => e.id)).toEqual([...inc.journal.map((e) => e.id), je(1).id]);
  });

  it("keeps every agent's heartbeat when agents report at once", async () => {
    const store = new AccStore(new MemoryKV());
    await store.kv.set("heartbeats", JSON.stringify({ "coverage-agent": { id: "coverage-agent", lastRunAt: "2026-12-01T00:00:00Z", lastOutcome: "success", runs24h: 1 } }));
    const ids = ["incident-commander", "slo-agent", "governance-agent", "postmortem-agent"] as const;
    await Promise.all(ids.map((id) => store.beat(id, { lastRunAt: new Date().toISOString(), lastOutcome: "success" })));
    const hb = await store.getHeartbeats();
    expect(Object.keys(hb).sort()).toEqual([...ids, "coverage-agent"].sort());
  });

  it("executes an approval once when two people decide at the same moment", async () => {
    const store = new AccStore(new MemoryKV());
    const out = await requestAction(store, req());
    if (out.outcome !== "approval-requested") throw new Error("expected approval");
    let runs = 0;
    const exec = () => {
      runs++;
      return Promise.resolve({ executor: "simulated" as const, ok: true, message: "ok", at: new Date().toISOString() });
    };
    const results = await Promise.allSettled([
      decideApproval(store, out.approval.id, "approved", "a", "", exec),
      decideApproval(store, out.approval.id, "approved", "b", "", exec),
      decideApproval(store, out.approval.id, "rejected", "c", "", exec),
    ]);
    expect(results.filter((r) => r.status === "fulfilled").length).toBe(1);
    expect(runs).toBeLessThanOrEqual(1);
  });

  it("decides and executes when App State returns the previous value right after a write", async () => {
    const kv = new StaleKV();
    const store = new AccStore(kv, { retryDelayMs: 0 });
    const inc = openIncident(DEFAULT_CONFIG, problem);
    await store.saveIncident(inc);
    const out = await requestAction(store, req({ incidentId: inc.id }));
    if (out.outcome !== "approval-requested") throw new Error("expected approval");
    kv.armed = true;
    let runs = 0;
    const exec = () => {
      runs++;
      return Promise.resolve({ executor: "simulated" as const, ok: true, message: "ok", at: new Date().toISOString() });
    };
    const a = await decideApproval(store, out.approval.id, "approved", "Application owner", "", exec);
    expect(a.execution?.ok).toBe(true);
    expect(runs).toBe(1);
    kv.armed = false;
    const stored = await store.getApproval(out.approval.id);
    expect(stored?.status).toBe("approved");
    expect(stored?.execution?.ok).toBe(true);
    const after = await store.getIncident(inc.id);
    expect(after?.status).toBe("monitoring");
    expect(after?.journal.map((e) => e.kind)).toEqual(["signal", "agent", "approval", "decision", "action", "agent"]);
  });

  it("recovers an approval left approved without an execution, even when the read-back lags", async () => {
    const kv = new StaleKV();
    const store = new AccStore(kv, { retryDelayMs: 0 });
    const out = await requestAction(store, req());
    if (out.outcome !== "approval-requested") throw new Error("expected approval");
    const old = new Date(Date.now() - 3 * 60_000).toISOString();
    // As left on a tenant by 0.3.5: our claim stored, status approved, nothing executed.
    await store.saveApproval({ ...out.approval, status: "approved", decidedAt: old, decidedBy: "x", claim: `x@${old}#abc123` });
    kv.armed = true;
    let runs = 0;
    const exec = () => {
      runs++;
      return Promise.resolve({ executor: "simulated" as const, ok: true, message: "ok", at: new Date().toISOString() });
    };
    const a = await decideApproval(store, out.approval.id, "approved", "Application owner", "", exec);
    expect(a.execution?.ok).toBe(true);
    expect(runs).toBe(1);
    kv.armed = false;
    expect((await store.getApproval(out.approval.id))?.execution?.ok).toBe(true);
    // Recent and unexecuted: still in progress, not decidable again.
    await store.saveApproval({ ...out.approval, status: "approved", decidedAt: new Date().toISOString(), claim: "y" });
    await expect(decideApproval(store, out.approval.id, "approved", "z", "", exec)).rejects.toThrow(/already approved/);
  });

  it("keeps sequential updates and appends when reads lag behind writes", async () => {
    const kv = new StaleKV();
    const store = new AccStore(kv, { retryDelayMs: 0 });
    kv.armed = true;
    const inc = openIncident(DEFAULT_CONFIG, problem);
    await store.saveIncident(inc);
    await store.appendJournal(inc.id, [je(1)]); // no read of the just-written body is needed
    await store.updateIncident(inc.id, (i) => {
      i.itsm = { ...i.itsm, incident: "SIM-INC-3" };
    });
    await store.updateIncident(inc.id, (i) => advance(i, "resolved", "governance-agent"));
    kv.armed = false;
    const back = await store.getIncident(inc.id);
    expect(back?.itsm.incident).toBe("SIM-INC-3");
    expect(back?.status).toBe("resolved");
    expect(back?.journal.some((e) => e.id === je(1).id)).toBe(true);
    expect(back?.journal.filter((e) => e.text.startsWith("Status → resolved")).length).toBe(1);
  });

  it("withdraws the pending approvals of a resolved incident", async () => {
    const store = new AccStore(new MemoryKV());
    const inc = openIncident(DEFAULT_CONFIG, problem);
    await store.saveIncident(inc);
    const out = await requestAction(store, req({ incidentId: inc.id }));
    if (out.outcome !== "approval-requested") throw new Error("expected approval");
    expect(await withdrawApprovals(store, inc.id, "resolved")).toBe(1);
    expect((await store.getApproval(out.approval.id))?.status).toBe("expired");
    expect((await store.getIncident(inc.id))?.journal.at(-1)?.text).toMatch(/^Incident resolved; request withdrawn: .*Nothing was executed\.$/);
    await expect(decideApproval(store, out.approval.id, "approved", "x")).rejects.toThrow(/already expired/);
  });

  it("refuses a decision that read the approval as pending before another decision completed", async () => {
    // Holds the first write of the late decider (its claim) until the other decision has finished.
    let release = () => {};
    let reached = () => {};
    const atGate = new Promise<void>((r) => (reached = r));
    const open = new Promise<void>((r) => (release = r));
    let armed = false;
    class GateKV extends MemoryKV {
      override async set(key: string, value: string) {
        if (armed && (key.startsWith("claim:") || key.startsWith("approval:"))) {
          armed = false;
          reached();
          await open;
        }
        return super.set(key, value);
      }
    }
    const store = new AccStore(new GateKV());
    const out = await requestAction(store, req());
    if (out.outcome !== "approval-requested") throw new Error("expected approval");
    let runs = 0;
    const exec = () => {
      runs++;
      return Promise.resolve({ executor: "simulated" as const, ok: true, message: "ok", at: new Date().toISOString() });
    };
    armed = true;
    const late = decideApproval(store, out.approval.id, "rejected", "late", "", exec);
    await atGate;
    await decideApproval(store, out.approval.id, "approved", "first", "", exec);
    release();
    await expect(late).rejects.toThrow(/already|someone else/);
    expect(runs).toBe(1);
    expect((await store.getApproval(out.approval.id))?.status).toBe("approved");
  });
});
