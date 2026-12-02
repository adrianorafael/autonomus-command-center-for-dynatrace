/**
 * Pure aggregation of workflow executions for the Agents screen. No I/O, unit-tested.
 *
 * Inputs are the fields of `Execution` from @dynatrace-sdk/client-automation that we use: `workflow`,
 * `state`, `startedAt`, `runtime` (seconds) and `stateInfo`. "No data" is never shown as zero: every
 * figure that has no finished execution behind it is `undefined` and renders as "—".
 */

export type ExecState = "CANCELLED" | "ERROR" | "PAUSED" | "RUNNING" | "SUCCESS" | "UNKNOWN";

export interface ExecLite {
  workflow: string;
  state: ExecState;
  startedAt?: Date | string | null;
  runtime: number;
  stateInfo?: string | null;
}

export type RangeId = "24h" | "7d" | "30d";

export const RANGES: Record<RangeId, { label: string; ms: number; buckets: number; per: string }> = {
  "24h": { label: "Last 24 h", ms: 24 * 3600_000, buckets: 24, per: "executions per hour" },
  "7d": { label: "7 days", ms: 7 * 24 * 3600_000, buckets: 28, per: "executions per 6 hours" },
  "30d": { label: "30 days", ms: 30 * 24 * 3600_000, buckets: 30, per: "executions per day" },
};

export interface Bucket {
  start: number;
  total: number;
  failed: number;
}

export interface SampleStats {
  /** Executions in the sample (all states). */
  sampled: number;
  /** Finished executions in the sample: SUCCESS, ERROR or CANCELLED. */
  finished: number;
  failed: number;
  meanSec?: number;
  medianSec?: number;
  p95Sec?: number;
  /** stateInfo of the most recent ERROR in the sample. */
  lastError?: string;
  buckets: Bucket[];
  /** Runtimes (seconds) of the finished executions in the sample, ascending. */
  runtimes: number[];
}

const FINISHED: ExecState[] = ["SUCCESS", "ERROR", "CANCELLED"];

const toMs = (d: Date | string | null | undefined): number | undefined => {
  if (!d) return undefined;
  const t = d instanceof Date ? d.getTime() : Date.parse(d);
  return Number.isFinite(t) ? t : undefined;
};

/** Nearest-rank percentile of a sorted array; undefined for an empty one. */
export function percentile(sorted: number[], p: number): number | undefined {
  if (sorted.length === 0) return undefined;
  const rank = Math.ceil((p / 100) * sorted.length);
  return sorted[Math.min(sorted.length, Math.max(1, rank)) - 1];
}

/** Aggregates a sample of executions over [now − range, now] into stats and equal-width buckets. */
export function aggregate(execs: ExecLite[], range: RangeId, now = Date.now()): SampleStats {
  const { ms, buckets: n } = RANGES[range];
  const from = now - ms;
  const width = ms / n;
  const buckets: Bucket[] = Array.from({ length: n }, (_, i) => ({ start: from + i * width, total: 0, failed: 0 }));
  const runtimes: number[] = [];
  let failed = 0;
  let finished = 0;
  let lastErrorAt = -Infinity;
  let lastError: string | undefined;
  let sampled = 0;
  for (const e of execs) {
    const t = toMs(e.startedAt);
    if (t === undefined || t < from || t > now) continue;
    sampled++;
    const b = buckets[Math.min(n - 1, Math.floor((t - from) / width))];
    b.total++;
    if (e.state === "ERROR") {
      b.failed++;
      failed++;
      if (t > lastErrorAt) {
        lastErrorAt = t;
        lastError = e.stateInfo ?? undefined;
      }
    }
    if (FINISHED.includes(e.state)) {
      finished++;
      if (Number.isFinite(e.runtime) && e.runtime >= 0) runtimes.push(e.runtime);
    }
  }
  runtimes.sort((a, b) => a - b);
  const meanSec = runtimes.length ? runtimes.reduce((s, x) => s + x, 0) / runtimes.length : undefined;
  return { sampled, finished, failed, meanSec, medianSec: percentile(runtimes, 50), p95Sec: percentile(runtimes, 95), lastError, buckets, runtimes };
}

/** Success rate in percent over the executions that succeeded or failed; undefined when there are none. */
export function successRate(success: number | undefined, errors: number | undefined): number | undefined {
  if (success === undefined || errors === undefined) return undefined;
  const d = success + errors;
  return d > 0 ? (success / d) * 100 : undefined;
}

/** "48 s", "1 min 52 s", "2 h 05 min"; "—" when unknown. */
export function runtimeText(sec: number | undefined): string {
  if (sec === undefined || !Number.isFinite(sec)) return "—";
  const s = Math.round(sec);
  if (s < 60) return `${s} s`;
  if (s < 3600) return `${Math.floor(s / 60)} min ${String(s % 60).padStart(2, "0")} s`;
  return `${Math.floor(s / 3600)} h ${String(Math.floor((s % 3600) / 60)).padStart(2, "0")} min`;
}

/** "97.8%" with one decimal below 100, "100%" at 100; "—" when unknown. */
export function rateText(p: number | undefined): string {
  if (p === undefined || !Number.isFinite(p)) return "—";
  return p >= 99.95 ? "100%" : `${p.toFixed(1)}%`;
}
