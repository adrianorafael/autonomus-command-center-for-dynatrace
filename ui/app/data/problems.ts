/**
 * Live Dynatrace problems for Mission Control (queries Q1, Q2 in core/queries.ts).
 * Refetch every 2 minutes while the tab is visible (runInBackground: false) — this is the only
 * recurring Grail cost of the app (~6.6 MB + ~10 MB scanned per refresh on the trial tenant).
 * Offline, a small fixed list stands in, so the screen can be reviewed without a tenant.
 */
import { useDql } from "@dynatrace-sdk/react-hooks";
import { convertQueryResultToTimeseries, type Timeseries } from "@dynatrace/strato-components/charts";
import { Q_ACTIVE_PROBLEMS, Q_LENS_24H, Q_PROBLEM_TREND } from "../core/queries";

export interface LiveProblem {
  id: string;
  displayId: string;
  name: string;
  category: string;
  start: string;
  users?: number;
  root?: string;
}

const REFRESH_MS = 120_000;

const str = (v: unknown): string => (typeof v === "string" ? v : typeof v === "number" ? String(v) : "");

const DEMO: LiveProblem[] = [
  { id: "P-DEMO-4127", displayId: "P-DEMO-4127", name: "Failure rate increase on checkout-service", category: "ERROR", start: new Date(Date.now() - 470_000).toISOString(), users: 3870, root: "pricing-engine" },
  { id: "P-DEMO-4131", displayId: "P-DEMO-4131", name: "Suspicious login burst on identity-service", category: "CUSTOM_ALERT", start: new Date(Date.now() - 150_000).toISOString() },
  { id: "P-DEMO-4129", displayId: "P-DEMO-4129", name: "Payment authorization slowdown", category: "SLOWDOWN", start: new Date(Date.now() - 260_000).toISOString(), users: 410, root: "payment-gateway" },
  { id: "P-DEMO-4120", displayId: "P-DEMO-4120", name: "Disk latency high on storage array", category: "RESOURCE_CONTENTION", start: new Date(Date.now() - 1_900_000).toISOString() },
];

export function useLiveProblems(offline: boolean) {
  const r = useDql(Q_ACTIVE_PROBLEMS, { enabled: !offline, refetchInterval: REFRESH_MS, runInBackground: false });
  if (offline) return { problems: DEMO, loading: false, error: undefined as string | undefined };
  const problems: LiveProblem[] = (r.data?.records ?? []).filter(Boolean).map((x) => {
    const rec = x as Record<string, unknown>;
    return {
      id: str(rec["event.id"]),
      displayId: str(rec["display_id"]) || str(rec["event.id"]),
      name: str(rec["event.name"]),
      category: str(rec["event.category"]),
      start: str(rec["event.start"]),
      users: rec["dt.davis.affected_users_count"] == null ? undefined : Number(rec["dt.davis.affected_users_count"]),
      root: str(rec["root_cause_entity_name"]) || undefined,
    };
  });
  return { problems, loading: r.isLoading, error: r.error?.message };
}

function demoTrend(): Timeseries[] {
  const now = Date.now();
  const cats = ["ERROR", "SLOWDOWN", "AVAILABILITY", "RESOURCE_CONTENTION"];
  return cats.map((c, ci) => ({
    name: c,
    datapoints: Array.from({ length: 36 }, (_, i) => {
      const start = new Date(now - (36 - i) * 600_000);
      const v = Math.max(0, Math.round(2 + Math.sin((i + ci * 5) / 4) * 2 + (i > 31 && ci === 0 ? 6 : 0)));
      return { start, end: new Date(start.getTime() + 600_000), value: v };
    }),
  }));
}

export function useProblemTrend(offline: boolean) {
  const r = useDql(Q_PROBLEM_TREND, { enabled: !offline, refetchInterval: REFRESH_MS, runInBackground: false });
  if (offline) return { series: demoTrend(), loading: false };
  let series: Timeseries[] = [];
  try {
    series = r.data ? convertQueryResultToTimeseries(r.data) : [];
  } catch {
    series = [];
  }
  return { series, loading: r.isLoading, error: r.error?.message };
}

export interface LensProblems {
  total: number;
  open: number;
}

/** Problems of the last 24 h per lens (Q6), refreshed every 5 minutes while visible. Offline: fixed demo numbers. */
export function useLensProblems(offline: boolean) {
  const r = useDql(Q_LENS_24H, { enabled: !offline, refetchInterval: 300_000, runInBackground: false });
  const out: Record<"NOC" | "SOC" | "BOC", LensProblems> = { NOC: { total: 0, open: 0 }, SOC: { total: 0, open: 0 }, BOC: { total: 0, open: 0 } };
  if (offline) {
    out.NOC = { total: 74, open: 3 };
    out.SOC = { total: 9, open: 1 };
    out.BOC = { total: 12, open: 1 };
    return { lenses: out, loading: false, error: undefined as string | undefined };
  }
  for (const x of r.data?.records ?? []) {
    const rec = (x ?? {}) as Record<string, unknown>;
    const lens = str(rec["lens"]) as keyof typeof out;
    if (lens in out) out[lens] = { total: Number(rec["total"] ?? 0), open: Number(rec["open"] ?? 0) };
  }
  return { lenses: out, loading: r.isLoading, error: r.error?.message };
}
