/**
 * Observability coverage evaluation used by the Coverage Agent.
 * Inputs are counts read with validated DQL (smartscapeNodes, bizevents) and the SLO list; the
 * output is a scored list of gaps with a recommendation each. Recommendations are L1: the agent
 * proposes, a person enables monitoring.
 */
import type { CoverageItem, CoverageSnapshot } from "./model";

export interface CoverageInput {
  nodeCounts: Record<string, number>; // smartscape node type → count
  sloCount: number;
  bizeventProviders: number;
  ownedEntities?: number; // entities with an owner, when known
}

const item = (i: Omit<CoverageItem, "level">): CoverageItem => ({ level: "L1", ...i });

export function evaluateCoverage(input: CoverageInput, now = new Date()): CoverageSnapshot {
  const n = (t: string) => input.nodeCounts[t] ?? 0;
  const hosts = n("HOST");
  const processes = n("PROCESS");
  const k8s = n("K8S_CLUSTER") + n("KUBERNETES_CLUSTER");
  const services = n("SERVICE");
  const frontends = n("FRONTEND") + n("APPLICATION");
  const items: CoverageItem[] = [
    item({
      scope: "Hosts with OneAgent",
      kind: "host",
      covered: hosts > 0,
      gap: hosts > 0 ? undefined : "No host is monitored, so root cause analysis cannot reach infrastructure.",
      recommendation: hosts > 0 ? undefined : "Install OneAgent on at least the hosts behind the services you alert on.",
    }),
    item({
      scope: "Process and code-level visibility",
      kind: "technology",
      covered: processes > 0,
      gap: processes > 0 ? undefined : "No process group is visible: traces stop at the service boundary.",
      recommendation: processes > 0 ? undefined : "Enable deep monitoring for the technologies your services run on.",
    }),
    item({
      scope: "Kubernetes",
      kind: "technology",
      covered: k8s > 0,
      gap: k8s > 0 ? undefined : "No Kubernetes cluster is connected.",
      recommendation: k8s > 0 ? undefined : "Connect the clusters that run production workloads (Dynatrace Operator).",
    }),
    item({
      scope: "Services",
      kind: "service",
      covered: services > 0,
      gap: services > 0 ? undefined : "No service is detected.",
      recommendation: services > 0 ? undefined : "Instrument the request path end to end.",
    }),
    item({
      scope: "Real user monitoring",
      kind: "frontend",
      covered: frontends > 0,
      gap: frontends > 0 ? undefined : "No frontend reports real user data.",
      recommendation: frontends > 0 ? undefined : "Enable RUM on the customer-facing frontends.",
    }),
    item({
      scope: "Business events",
      kind: "bizevents",
      covered: input.bizeventProviders > 0,
      gap: input.bizeventProviders > 0 ? undefined : "No business event is captured, so impact is estimated, not measured.",
      recommendation: input.bizeventProviders > 0 ? undefined : "Capture order and checkout outcomes as business events.",
    }),
    item({
      scope: "Service level objectives",
      kind: "slo",
      covered: input.sloCount > 0,
      gap: input.sloCount > 0 ? undefined : "No SLO exists, so error budgets cannot guide freezes.",
      recommendation: input.sloCount > 0 ? undefined : "Create an availability SLO for each critical service.",
    }),
  ];
  if (input.ownedEntities !== undefined) {
    items.push(
      item({
        scope: "Ownership",
        kind: "ownership",
        covered: input.ownedEntities > 0,
        gap: input.ownedEntities > 0 ? undefined : "No entity has an owner, so approvals have no natural approver.",
        recommendation: input.ownedEntities > 0 ? undefined : "Define teams in Ownership and tag entities with them.",
      }),
    );
  }
  const score = Math.round((items.filter((i) => i.covered).length / items.length) * 100);
  return { evaluatedAt: now.toISOString(), score, items, counts: { ...input.nodeCounts, slos: input.sloCount, bizeventProviders: input.bizeventProviders }, source: "smartscape" };
}
