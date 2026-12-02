import { describe, expect, it } from "vitest";
import { aggregate, percentile, rateText, runtimeText, successRate, type ExecLite } from "./executionStats";

const NOW = Date.parse("2026-12-02T14:00:00Z");
const at = (minAgo: number) => new Date(NOW - minAgo * 60_000);

describe("execution aggregation", () => {
  it("returns undefined, not zero, when nothing ran", () => {
    const s = aggregate([], "24h", NOW);
    expect(s.sampled).toBe(0);
    expect(s.meanSec).toBeUndefined();
    expect(s.p95Sec).toBeUndefined();
    expect(s.buckets).toHaveLength(24);
    expect(successRate(0, 0)).toBeUndefined();
    expect(rateText(undefined)).toBe("—");
    expect(runtimeText(undefined)).toBe("—");
  });

  it("buckets by hour, counts failures and ignores running executions in runtime stats", () => {
    const execs: ExecLite[] = [
      { workflow: "w", state: "SUCCESS", startedAt: at(5), runtime: 10 },
      { workflow: "w", state: "ERROR", startedAt: at(10), runtime: 30, stateInfo: "no permission" },
      { workflow: "w", state: "ERROR", startedAt: at(200), runtime: 20, stateInfo: "older" },
      { workflow: "w", state: "RUNNING", startedAt: at(1), runtime: 999 },
      { workflow: "w", state: "SUCCESS", startedAt: at(60 * 25), runtime: 5 }, // outside 24 h
    ];
    const s = aggregate(execs, "24h", NOW);
    expect(s.sampled).toBe(4);
    expect(s.finished).toBe(3);
    expect(s.failed).toBe(2);
    expect(s.meanSec).toBe(20);
    expect(s.medianSec).toBe(20);
    expect(s.lastError).toBe("no permission");
    const last = s.buckets[23];
    expect(last.total).toBe(3);
    expect(last.failed).toBe(1);
    expect(s.buckets.reduce((n, b) => n + b.total, 0)).toBe(4);
  });

  it("uses daily buckets for 30 days", () => {
    expect(aggregate([], "30d", NOW).buckets).toHaveLength(30);
    expect(aggregate([], "7d", NOW).buckets).toHaveLength(28);
  });

  it("computes nearest-rank percentiles and readable text", () => {
    expect(percentile([1, 2, 3, 4, 5, 6, 7, 8, 9, 10], 95)).toBe(10);
    expect(percentile([1, 2, 3], 50)).toBe(2);
    expect(successRate(97, 3)).toBeCloseTo(97);
    expect(rateText(97.84)).toBe("97.8%");
    expect(rateText(100)).toBe("100%");
    expect(runtimeText(112)).toBe("1 min 52 s");
    expect(runtimeText(48)).toBe("48 s");
  });
});
