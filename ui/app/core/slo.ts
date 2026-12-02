/**
 * SLO math used by the SLO Agent. Inputs come from the SLO API evaluation
 * (serviceLevelObjectivesEvaluationClient): compliance `value` (%) and `errorBudget` (percentage points).
 */
import type { SloStatus } from "./model";

/** Share of the error budget left, 0..100. 100 = untouched, 0 = exhausted (negative values clamp to 0). */
export function budgetRemainingPct(value: number, target: number): number {
  const allowed = 100 - target;
  if (allowed <= 0) return value >= target ? 100 : 0;
  const left = (value - target) / allowed;
  return Math.max(0, Math.min(100, Math.round(left * 1000) / 10));
}

/**
 * Burn rate over the evaluated window: consumed error ÷ allowed error.
 * 1.0 spends exactly the budget by the end of the window; above 1 exhausts it early.
 */
export function burnRate(value: number, target: number): number {
  const allowed = 100 - target;
  if (allowed <= 0) return value >= 100 ? 0 : Infinity;
  return Math.round(((100 - value) / allowed) * 100) / 100;
}

export type SloRisk = "healthy" | "watch" | "at-risk" | "exhausted" | "unknown";

export function riskOf(s: Pick<SloStatus, "budgetRemainingPct" | "burnRate" | "status">): SloRisk {
  if (s.status === "ERROR" || s.status === "UNKNOWN" || s.budgetRemainingPct === undefined) return "unknown";
  if (s.budgetRemainingPct <= 0) return "exhausted";
  if (s.budgetRemainingPct < 25 || (s.burnRate ?? 0) >= 2) return "at-risk";
  if (s.budgetRemainingPct < 50 || (s.burnRate ?? 0) >= 1) return "watch";
  return "healthy";
}

/** The SLO Agent proposes a deployment freeze when the budget is at risk or exhausted. */
export function shouldProposeFreeze(s: SloStatus): boolean {
  const r = riskOf(s);
  return (r === "at-risk" || r === "exhausted") && (s.freeze ?? "none") === "none";
}

export function toStatus(
  slo: { id: string; name: string; target: number; warning?: number; owner?: string },
  ev: { status?: SloStatus["status"]; value?: number; errorBudget?: number; message?: string } | undefined,
): SloStatus {
  const base: SloStatus = { id: slo.id, name: slo.name, target: slo.target, warning: slo.warning, owner: slo.owner, status: ev?.status ?? "UNKNOWN", message: ev?.message };
  if (typeof ev?.value !== "number") return base;
  return {
    ...base,
    value: Math.round(ev.value * 100) / 100,
    errorBudget: ev.errorBudget,
    budgetRemainingPct: budgetRemainingPct(ev.value, slo.target),
    burnRate: burnRate(ev.value, slo.target),
  };
}
