import { describe, expect, it } from "vitest";
import { formatHours, projectExhaustion, windowHoursOf, type BudgetHistory } from "./slo-budget";

const hist = (burns: BudgetHistory["burns"], windowHours = 168): BudgetHistory => ({
  source: "slo-api",
  windowHours,
  windowLabel: "",
  windowAssumed: false,
  points: [],
  burns,
  loading: false,
});

describe("slo budget projection", () => {
  it("reads rolling windows from SLO criteria", () => {
    expect(windowHoursOf("now-7d", "now")).toBe(168);
    expect(windowHoursOf("now-30d")).toBe(720);
    expect(windowHoursOf("now-6h")).toBe(6);
    expect(windowHoursOf("now-7d", "now-1d")).toBeUndefined();
    expect(windowHoursOf("2026-12-01T00:00:00Z")).toBeUndefined();
  });

  it("projects linearly at the 6 h burn rate first", () => {
    // 50 % left, 7-day window, burning 4× → the whole budget lasts 42 h, half of it 21 h.
    const p = projectExhaustion(50, hist([{ label: "1 h", hours: 1, burn: 10 }, { label: "6 h", hours: 6, burn: 4 }]));
    expect(p.basis).toBe("the 6 h burn rate");
    expect(p.hoursLeft).toBeCloseTo(21);
  });

  it("skips windows without data and falls back to the snapshot burn rate", () => {
    const p = projectExhaustion(30, hist([{ label: "6 h", hours: 6 }]), 2);
    expect(p.burn).toBe(2);
    expect(p.hoursLeft).toBeCloseTo(0.3 * 84);
  });

  it("does not project when the burn is at or below 1×, and flags an exhausted budget", () => {
    expect(projectExhaustion(60, hist([{ label: "24 h", hours: 24, burn: 0.8 }])).hoursLeft).toBeUndefined();
    expect(projectExhaustion(0, hist([])).exhausted).toBe(true);
  });

  it("formats durations", () => {
    expect(formatHours(0.5)).toBe("30 min");
    expect(formatHours(5.5)).toBe("5 h 30 min");
    expect(formatHours(54)).toBe("2 d 6 h");
  });
});
