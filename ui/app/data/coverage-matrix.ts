/**
 * Entity × capability coverage matrix for the Coverage screen.
 *
 * Sources, in order:
 * 1. Demo (offline, or a demo coverage snapshot): a fixed set of entities that matches the scenario —
 *    pricing-engine runs Python with deep monitoring off, checkout outcomes are only partly captured — and
 *    scores 20 of 28 applicable capabilities (71 %), the scenario's Coverage Agent score.
 * 2. Live: Smartscape services and frontends (query Q_COVERAGE_ENTITIES below, executed on a tenant on
 *    2026-12-02, shape: { id, type, name, rum: boolean | null, "frontend.type": string | null }). Only real
 *    user monitoring can be assessed with the app's current scopes; logs, traces, runtime metrics,
 *    vulnerabilities and business events per entity stay "not assessed" rather than shown as gaps.
 */
import { useDql } from "@dynatrace-sdk/react-hooks";

export type CapabilityId = "fullstack" | "traces" | "logs" | "runtime" | "rum" | "vulns" | "bizevents";
export type CellState = "active" | "partial" | "gap" | "na" | "unassessed";
export type Lens = "NOC" | "SOC" | "BOC";

export const CAPABILITIES: { id: CapabilityId; label: string; lens: Lens }[] = [
  { id: "fullstack", label: "Full-Stack", lens: "NOC" },
  { id: "traces", label: "Traces and code", lens: "NOC" },
  { id: "logs", label: "Logs", lens: "NOC" },
  { id: "runtime", label: "Runtime metrics", lens: "NOC" },
  { id: "rum", label: "Real user", lens: "NOC" },
  { id: "vulns", label: "Vulnerabilities", lens: "SOC" },
  { id: "bizevents", label: "Business events", lens: "BOC" },
];

export type EntityKind = "service" | "database" | "ingress" | "cluster" | "frontend" | "host" | "process";

export interface MatrixRow {
  id: string;
  name: string;
  tech: string; // "Python 3.12 · technology off"
  kind: EntityKind;
  cells: Record<CapabilityId, CellState>;
}

export interface CoverageMatrix {
  source: "demo" | "smartscape";
  rows: MatrixRow[];
  note?: string;
}

const row = (id: string, name: string, tech: string, kind: EntityKind, c: string): MatrixRow => {
  // c: one letter per capability in CAPABILITIES order — A active, P partial, G gap, N not applicable
  const map: Record<string, CellState> = { A: "active", P: "partial", G: "gap", N: "na", U: "unassessed" };
  const cells = Object.fromEntries(CAPABILITIES.map((cap, i) => [cap.id, map[c[i]] ?? "unassessed"])) as Record<CapabilityId, CellState>;
  return { id, name, tech, kind, cells };
};

/** Demonstration entities, consistent with the scenario incident and coverage snapshot. */
export const DEMO_MATRIX: CoverageMatrix = {
  source: "demo",
  rows: [
    row("demo-checkout", "checkout-service", "Java 21 · service", "service", "AAAAAAP"),
    row("demo-pricing", "pricing-engine", "Python 3.12 · technology off", "service", "AGPGNGG"),
    row("demo-payment", "payment-gateway", "Go 1.22 · service", "service", "APAANGN"),
    row("demo-orders-db", "orders-db", "PostgreSQL 15 · database", "database", "ANGPNNN"),
    row("demo-ingress", "nginx-ingress", "NGINX · ingress", "ingress", "AAAANNN"),
    row("demo-cluster", "prod-eu-1", "Kubernetes cluster", "cluster", "ANANNAN"),
  ],
};

/** Q_COVERAGE_ENTITIES: services and frontends Smartscape knows, with the RUM switch of frontends. */
export const Q_COVERAGE_ENTITIES = `smartscapeNodes "*"
| filter in(type, array("SERVICE", "FRONTEND"))
| fields id, type, name, rum = dt.rum.instrumentation.rum.enabled, frontend.type
| sort type asc, name asc
| limit 30`;

const KIND: Record<string, EntityKind> = { SERVICE: "service", FRONTEND: "frontend", HOST: "host", PROCESS: "process", K8S_CLUSTER: "cluster" };
const TYPE_TEXT: Record<string, string> = { SERVICE: "service", FRONTEND: "frontend", HOST: "host", PROCESS: "process", K8S_CLUSTER: "Kubernetes cluster" };

const str = (v: unknown) => (typeof v === "string" ? v : "");

export function liveRow(rec: Record<string, unknown>): MatrixRow {
  const type = str(rec.type);
  const kind = KIND[type] ?? "service";
  const frontend = type === "FRONTEND";
  const rum: CellState = frontend ? (rec.rum === true ? "active" : "gap") : "na";
  const unassessedOrNa = (applies: boolean): CellState => (applies ? "unassessed" : "na");
  return {
    id: str(rec.id),
    name: str(rec.name) || str(rec.id),
    tech: [str(rec["frontend.type"]), TYPE_TEXT[type] ?? type.toLowerCase()].filter(Boolean).join(" · "),
    kind,
    cells: {
      fullstack: unassessedOrNa(!frontend),
      traces: unassessedOrNa(!frontend),
      logs: unassessedOrNa(!frontend),
      runtime: unassessedOrNa(kind === "process" || kind === "host"),
      rum,
      vulns: unassessedOrNa(kind === "service" || kind === "process"),
      bizevents: unassessedOrNa(kind === "service" || frontend),
    },
  };
}

/** The matrix to show: demo fixture, or Smartscape entities when the snapshot comes from a tenant. */
export function useCoverageMatrix(demo: boolean): { matrix: CoverageMatrix; loading: boolean; error?: string } {
  const r = useDql(Q_COVERAGE_ENTITIES, { enabled: !demo, runInBackground: false });
  if (demo) return { matrix: DEMO_MATRIX, loading: false };
  const rows = (r.data?.records ?? []).filter(Boolean).map((x) => liveRow(x as Record<string, unknown>));
  return {
    matrix: {
      source: "smartscape",
      rows,
      note: "Per-entity logs, traces, runtime metrics, vulnerabilities and business events need read scopes the app does not hold yet, so they show as not assessed.",
    },
    loading: r.isLoading,
    error: r.error?.message,
  };
}

const WEIGHT: Partial<Record<CellState, number>> = { active: 1, partial: 0.5, gap: 0 };

/** Score of a set of cells: active 1, partial 0.5, gap 0; not applicable and not assessed do not count. */
export function scoreCells(cells: CellState[]): { score?: number; applicable: number; points: number } {
  const counted = cells.filter((c) => WEIGHT[c] !== undefined);
  const points = counted.reduce((a, c) => a + (WEIGHT[c] ?? 0), 0);
  return { score: counted.length ? Math.round((points / counted.length) * 100) : undefined, applicable: counted.length, points };
}

export const rowScore = (r: MatrixRow) => scoreCells(Object.values(r.cells));

export function matrixStats(m: CoverageMatrix) {
  const all = m.rows.flatMap((r) => Object.values(r.cells));
  return {
    ...scoreCells(all),
    gaps: all.filter((c) => c === "gap").length,
    partial: all.filter((c) => c === "partial").length,
    unassessed: all.filter((c) => c === "unassessed").length,
  };
}

export function lensScores(m: CoverageMatrix): { lens: Lens; score?: number; applicable: number }[] {
  return (["NOC", "SOC", "BOC"] as Lens[]).map((lens) => {
    const caps = CAPABILITIES.filter((c) => c.lens === lens).map((c) => c.id);
    const s = scoreCells(m.rows.flatMap((r) => caps.map((c) => r.cells[c])));
    return { lens, score: s.score, applicable: s.applicable };
  });
}
