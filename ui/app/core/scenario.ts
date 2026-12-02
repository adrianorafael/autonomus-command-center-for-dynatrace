/**
 * Demonstration scenario. Every record carries demo: true (or source: "demo") so Settings →
 * "Clear demo data" removes exactly these. Timestamps are relative to `now`, so the scenario always
 * looks live. Names are roles and fictional teams, never real people.
 */
import type { Approval, CoverageSnapshot, Incident, JournalEntry, Postmortem, SloSnapshot } from "./model";
import { AccStore } from "./store";

const ago = (now: Date, min: number, sec = 0) => new Date(now.getTime() - (min * 60 + sec) * 1000).toISOString();
const ahead = (now: Date, min: number) => new Date(now.getTime() + min * 60_000).toISOString();

let k = 0;
const je = (at: string, e: Omit<JournalEntry, "id" | "at">): JournalEntry => ({ id: `j-demo-${++k}`, at, ...e });

export function buildScenario(now = new Date()) {
  k = 0;
  const day = now.toISOString().slice(0, 10).replace(/-/g, "");
  const live: Incident = {
    id: `ACC-${day}-DEMO1`,
    problemId: "P-DEMO-4127",
    displayId: "P-DEMO-4127",
    title: "Checkout failures after the new pricing engine rollout",
    severity: "P1",
    lens: "BOC",
    status: "mitigating",
    major: true,
    services: ["checkout-service", "pricing-engine", "payment-gateway"],
    environment: "production",
    detectedAt: ago(now, 7, 50),
    declaredAt: ago(now, 7, 15),
    commander: "incident-commander",
    hypotheses: [
      {
        id: "h-demo-1",
        agent: "sre-agent",
        text: "Feature flag new-pricing-engine at 50% makes PricingEngineV2 throw on carts with a free-shipping coupon.",
        confidence: 0.91,
        status: "confirmed",
        evidence: ["PricingEngineV2 exceptions start 14 s after the flag change", "Failure rate 38% only on carts with coupon FREESHIP", "Release v2.31.0 deployed 5 min before detection"],
      },
      { id: "h-demo-2", agent: "database-agent", text: "Connection pool exhaustion on orders-db.", confidence: 0.18, status: "discarded", evidence: ["Pool usage 41%, no wait events"] },
      { id: "h-demo-3", agent: "kubernetes-agent", text: "Pod restarts of checkout-service after OOM.", confidence: 0.07, status: "discarded", evidence: ["0 restarts in the last hour"] },
    ],
    agents: [
      { id: "incident-commander", state: "working", note: "Waiting for recovery verification" },
      { id: "sre-agent", state: "done", note: "Verdict delivered, confidence 0.91" },
      { id: "database-agent", state: "done", note: "Hypothesis discarded" },
      { id: "kubernetes-agent", state: "done", note: "Hypothesis discarded" },
      { id: "governance-agent", state: "working", note: "Change CHG0031902 in review" },
      { id: "remediation-agent", state: "waiting", note: "Waiting for the application owner" },
    ],
    itsm: { system: "servicenow", incident: "INC0045127", changes: ["CHG0031902"], lastSyncAt: ago(now, 0, 40) },
    impact: { ordersAtRisk: 1214, revenueAtRisk: 152000, affectedUsers: 3870, source: "bizevents" },
    humanWarRoom: { provider: "teams", joinedRoles: ["Incident manager", "Payments on-call"], open: true },
    journal: [
      je(ago(now, 13), { kind: "signal", actor: "dynatrace", text: "Release v2.31.0 of checkout-service deployed; flag new-pricing-engine set to 50%." }),
      je(ago(now, 7, 50), { kind: "signal", actor: "dynatrace", ref: "P-DEMO-4127", text: "Problem detected: failure rate increase on checkout-service (38%)." }),
      je(ago(now, 7, 15), { kind: "agent", actor: "incident-commander", level: "L3", text: "Major incident declared as P1 (BOC lens): 3,870 users affected. Investigation agents dispatched." }),
      je(ago(now, 7, 10), { kind: "itsm", actor: "governance-agent", level: "L3", ref: "INC0045127", text: "ITSM incident INC0045127 created and linked to the problem." }),
      je(ago(now, 7, 5), { kind: "comms", actor: "incident-commander", level: "L3", text: "Human war room opened in Teams; incident manager and payments on-call paged." }),
      je(ago(now, 6, 40), { kind: "agent", actor: "sre-agent", text: "Investigation started on P-DEMO-4127 (run-agent, dt-system-incident-agent)." }),
      je(ago(now, 5, 20), { kind: "hypothesis", actor: "database-agent", confidence: 0.18, text: "Discarded: connection pool exhaustion on orders-db (pool usage 41%)." }),
      je(ago(now, 4, 55), { kind: "hypothesis", actor: "kubernetes-agent", confidence: 0.07, text: "Discarded: pod restarts of checkout-service (0 restarts)." }),
      je(ago(now, 3, 50), { kind: "hypothesis", actor: "sre-agent", confidence: 0.91, text: "Verdict: flag new-pricing-engine at 50% makes PricingEngineV2 throw on carts with a free-shipping coupon." }),
      je(ago(now, 3, 40), { kind: "agent", actor: "remediation-agent", level: "L2", text: "Proposes: turn feature flag new-pricing-engine off in production. Rollback of v2.31.0 kept as fallback." }),
      je(ago(now, 3, 38), { kind: "approval", actor: "action-gateway", level: "L2", ref: "APR-DEMO-1", text: "Approval requested from Application owner: Turn a feature flag off on new-pricing-engine." }),
      je(ago(now, 3, 30), { kind: "itsm", actor: "governance-agent", level: "L3", ref: "CHG0031902", text: "Emergency change CHG0031902 drafted for the flag change." }),
      je(ago(now, 1, 10), { kind: "agent", actor: "slo-agent", level: "L1", text: "Checkout availability SLO burned 41% of the monthly budget in 8 minutes. Freeze proposal prepared." }),
      je(ago(now, 1, 5), { kind: "approval", actor: "action-gateway", level: "L2", ref: "APR-DEMO-2", text: "Approval requested from Application owner: Freeze deployments on Checkout availability." }),
      je(ago(now, 0, 50), { kind: "agent", actor: "governance-agent", level: "L1", text: "Recommends: Create the ITSM problem on pricing-engine. A post-mortem will list corrective actions; the record opens at closure." }),
    ],
    demo: true,
  };

  const resolved: Incident = {
    id: `ACC-${day}-DEMO0`,
    problemId: "P-DEMO-3990",
    displayId: "P-DEMO-3990",
    title: "Search latency degradation in eu-west",
    severity: "P3",
    lens: "NOC",
    status: "resolved",
    major: false,
    services: ["search-api"],
    environment: "production",
    detectedAt: ago(now, 300),
    declaredAt: ago(now, 298),
    mitigatedAt: ago(now, 282),
    resolvedAt: ago(now, 270),
    commander: "incident-commander",
    hypotheses: [{ id: "h-demo-9", agent: "sre-agent", text: "Index rebuild job overlapping with peak traffic.", confidence: 0.86, status: "confirmed", evidence: ["CPU 92% on search nodes during the rebuild"] }],
    agents: [{ id: "incident-commander", state: "done" }, { id: "sre-agent", state: "done" }],
    itsm: { system: "servicenow", incident: "INC0045098", problem: "PRB0009120", lastSyncAt: ago(now, 268) },
    journal: [
      je(ago(now, 300), { kind: "signal", actor: "dynatrace", text: "Problem detected: response time degradation on search-api." }),
      je(ago(now, 298), { kind: "agent", actor: "incident-commander", level: "L3", text: "Incident opened as P3 (NOC lens)." }),
      je(ago(now, 290), { kind: "hypothesis", actor: "sre-agent", confidence: 0.86, text: "Verdict: index rebuild job overlapping with peak traffic." }),
      je(ago(now, 284), { kind: "action", actor: "action-gateway", level: "L3", text: "Done: Scale a workload on search-api from 4 to 6 replicas (staging policy L3)." }),
      je(ago(now, 270), { kind: "agent", actor: "incident-commander", text: "Status → resolved. Latency back under the 400 ms objective." }),
    ],
    demo: true,
  };

  const soc: Incident = {
    id: `ACC-${day}-DEMO2`,
    problemId: "P-DEMO-4131",
    displayId: "P-DEMO-4131",
    title: "Suspicious login burst against the customer identity service",
    severity: "P3",
    lens: "SOC",
    status: "investigating",
    major: false,
    services: ["identity-service"],
    environment: "production",
    detectedAt: ago(now, 2, 30),
    declaredAt: ago(now, 2, 10),
    commander: "incident-commander",
    hypotheses: [{ id: "h-demo-5", agent: "threat-triage-agent", text: "Credential stuffing from a small set of autonomous systems.", confidence: 0.64, status: "open", evidence: ["94% failed logins from 3 networks"] }],
    agents: [
      { id: "incident-commander", state: "working" },
      { id: "threat-triage-agent", state: "working", note: "Dynatrace Threat Triage template" },
    ],
    itsm: { system: "servicenow", incident: "INC0045131", lastSyncAt: ago(now, 1, 50) },
    journal: [
      je(ago(now, 2, 30), { kind: "signal", actor: "dynatrace", text: "Security event: 1,900 failed logins in 2 minutes on identity-service." }),
      je(ago(now, 2, 10), { kind: "agent", actor: "incident-commander", level: "L3", text: "Incident opened as P3 (SOC lens). Threat Triage agent dispatched." }),
    ],
    demo: true,
  };

  const approvals: Approval[] = [
    {
      id: "APR-DEMO-1",
      incidentId: live.id,
      request: {
        incidentId: live.id,
        action: "feature-flag-off",
        environment: "production",
        target: "new-pricing-engine",
        reason: "Confirmed hypothesis (0.91): the flag makes PricingEngineV2 fail on coupon carts. Turning it off restores the previous engine without a deploy.",
        requestedBy: "remediation-agent",
        confidence: 0.91,
        params: { provider: "DevCycle", rollbackFallback: "v2.31.0" },
      },
      level: "L2",
      risk: "medium",
      approverRole: "Application owner",
      channel: "app",
      requestedAt: ago(now, 3, 38),
      expiresAt: ahead(now, 56),
      status: "pending",
      demo: true,
    },
    {
      id: "APR-DEMO-2",
      incidentId: live.id,
      request: {
        incidentId: live.id,
        action: "freeze-deployments",
        environment: "production",
        target: "Checkout availability",
        reason: "Checkout availability SLO burned 41% of its monthly budget in 8 minutes. Freeze until the budget recovers above 50% or 24 h pass.",
        requestedBy: "slo-agent",
        confidence: 0.88,
        params: { scope: "checkout-service, pricing-engine", maxHours: 24 },
      },
      level: "L2",
      risk: "high",
      approverRole: "Application owner",
      channel: "app",
      requestedAt: ago(now, 1, 5),
      expiresAt: ahead(now, 59),
      status: "pending",
      demo: true,
    },
    {
      id: "APR-DEMO-0",
      incidentId: resolved.id,
      request: { incidentId: resolved.id, action: "rollback-deployment", environment: "production", target: "search-api v5.4.1", reason: "Proposed as fallback before the scale-out worked.", requestedBy: "remediation-agent", confidence: 0.55 },
      level: "L2",
      risk: "high",
      approverRole: "Application owner",
      channel: "app",
      requestedAt: ago(now, 286),
      expiresAt: ago(now, 226),
      status: "rejected",
      decidedAt: ago(now, 283),
      decidedBy: "Search owner",
      comment: "Scale-out is enough; no rollback.",
      demo: true,
    },
  ];

  const pm: Postmortem = {
    id: "PM-DEMO-1",
    incidentId: resolved.id,
    title: "Search latency degradation in eu-west",
    status: "in-review",
    createdAt: ago(now, 260),
    createdBy: "postmortem-agent",
    summary:
      "For 30 minutes, search responses in eu-west took 1.8 s at the 90th percentile instead of under 400 ms. A nightly index rebuild had been moved to 09:00 and overlapped with peak traffic. Scaling search-api from 4 to 6 replicas restored latency; no deploy was needed.",
    impact: { affectedUsers: 5200, affectedSessions: 7400, source: "estimate" },
    timeline: [
      { at: ago(now, 330), text: "Index rebuild job starts (schedule changed the day before)" },
      { at: ago(now, 300), text: "Detection: response time problem opened by Dynatrace Intelligence", key: true },
      { at: ago(now, 298), text: "Incident opened as P3, SRE Agent dispatched" },
      { at: ago(now, 290), text: "Verdict, confidence 0.86" },
      { at: ago(now, 284), text: "Scale-out from 4 to 6 replicas (L3 in staging policy, informed)" },
      { at: ago(now, 283), text: "Human decision: rollback rejected by the search owner", key: true },
      { at: ago(now, 270), text: "Recovery verified", key: true },
    ],
    trigger: "Index rebuild job rescheduled into business hours.",
    rootCause: "The rebuild saturates CPU on the search nodes; the service has no headroom for peak traffic at the same time.",
    factors: ["The schedule change had no change record.", "Autoscaling reacts to request count, not CPU.", "No SLO exists for search latency, so no early burn alert."],
    wentWell: ["Detection to verdict in 10 minutes.", "The scale-out needed no human action."],
    wentWrong: ["The schedule change bypassed change management.", "Impact is an estimate: no business event measures abandoned searches."],
    lucky: ["Traffic was 30% below the weekly peak."],
    actions: [
      { text: "Move the index rebuild back to 02:00 and register it as a standard change", ownerRole: "Search team", due: ahead(now, 60 * 24 * 2).slice(0, 10), ref: "PRB0009120 · T1", status: "open" },
      { text: "Autoscale search-api on CPU as well as request count", ownerRole: "Platform team", due: ahead(now, 60 * 24 * 7).slice(0, 10), ref: "CHG0031880", status: "open" },
      { text: "Create a latency SLO for search-api", ownerRole: "Observability lead", due: ahead(now, 60 * 24 * 5).slice(0, 10), status: "open" },
    ],
    suggestedBizevents: [
      { name: "search.query.abandoned", why: "Would measure abandoned searches instead of estimating impact from sessions.", source: "search-api · POST /search" },
      { name: "search.result.clicked", why: "Would show whether slow results reduce conversion.", source: "web frontend" },
    ],
    timeToDetectSec: 1800,
    timeToMitigateSec: 960,
    humanDecisions: 1,
    demo: true,
  };
  resolved.postmortemId = pm.id;

  const slo: SloSnapshot = {
    evaluatedAt: ago(now, 1, 10),
    source: "demo",
    slos: [
      { id: "slo-demo-1", name: "Checkout availability", target: 99.5, warning: 99.7, value: 99.63, budgetRemainingPct: 26, burnRate: 3.4, status: "WARNING", owner: "Payments team", freeze: "proposed" },
      { id: "slo-demo-2", name: "Payment authorization latency < 800 ms", target: 99, warning: 99.3, value: 99.21, budgetRemainingPct: 21, burnRate: 1.6, status: "WARNING", owner: "Payments team", freeze: "none" },
      { id: "slo-demo-3", name: "Search latency < 400 ms", target: 95, warning: 96, value: 98.2, budgetRemainingPct: 64, burnRate: 0.7, status: "SUCCESS", owner: "Search team", freeze: "none" },
      { id: "slo-demo-4", name: "Login success", target: 99.9, warning: 99.95, value: 99.96, budgetRemainingPct: 60, burnRate: 0.4, status: "SUCCESS", owner: "Identity team", freeze: "none" },
      { id: "slo-demo-5", name: "Catalog availability", target: 99.5, warning: 99.7, value: 99.92, budgetRemainingPct: 84, burnRate: 0.16, status: "SUCCESS", owner: "Catalog team", freeze: "none" },
      { id: "slo-demo-6", name: "Order confirmation e-mail sent < 2 min", target: 98, warning: 98.5, value: 97.4, budgetRemainingPct: 0, burnRate: 1.3, status: "FAILURE", owner: "Notifications team", freeze: "active" },
    ],
  };

  const coverage: CoverageSnapshot = {
    evaluatedAt: ago(now, 90),
    score: 71,
    source: "demo",
    counts: { HOST: 42, PROCESS: 188, SERVICE: 61, FRONTEND: 3, K8S_CLUSTER: 2, slos: 6, bizeventProviders: 2 },
    summary:
      "Coverage is good on hosts and services. Two gaps matter for incidents: the pricing-engine runs Python with deep monitoring off, so traces stop at its boundary, and checkout outcomes are measured but cart abandonment is not.",
    items: [
      { scope: "Hosts with OneAgent", kind: "host", covered: true, level: "L1" },
      { scope: "Process and code-level visibility", kind: "technology", covered: false, gap: "pricing-engine (Python): deep monitoring is off, traces stop at the service boundary.", recommendation: "Enable Python monitoring for the pricing-engine process group.", level: "L1" },
      { scope: "Kubernetes", kind: "technology", covered: true, level: "L1" },
      { scope: "Services", kind: "service", covered: true, level: "L1" },
      { scope: "Real user monitoring", kind: "frontend", covered: true, level: "L1" },
      { scope: "Business events", kind: "bizevents", covered: false, gap: "Cart abandonment is not captured, so 31% of the impact value is estimated.", recommendation: "Capture checkout.cart.abandoned from POST /cart/close.", level: "L1" },
      { scope: "Service level objectives", kind: "slo", covered: true, level: "L1" },
      { scope: "Ownership", kind: "ownership", covered: false, gap: "14 of 61 services have no owner team.", recommendation: "Assign owners in Ownership; approvals for them fall back to the operations lead.", level: "L1" },
    ],
  };

  return { incidents: [live, resolved, soc], approvals, postmortems: [pm], slo, coverage };
}

export async function seedScenario(store: AccStore, now = new Date()): Promise<number> {
  const s = buildScenario(now);
  await store.clearDemo();
  for (const i of s.incidents) await store.saveIncident(i);
  for (const a of s.approvals) await store.saveApproval(a);
  for (const p of s.postmortems) await store.savePostmortem(p);
  if (!(await store.getSloSnapshot()) || (await store.getSloSnapshot())?.source === "demo") await store.saveSloSnapshot(s.slo);
  if (!(await store.getCoverageSnapshot()) || (await store.getCoverageSnapshot())?.source === "demo") await store.saveCoverageSnapshot(s.coverage);
  return s.incidents.length + s.approvals.length + s.postmortems.length;
}
