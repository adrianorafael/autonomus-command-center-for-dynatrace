/**
 * Custom workflow action "Request action through the ACC Action Gateway".
 * The only way an agent workflow asks for a side effect. The gateway applies the autonomy policy
 * and records, asks for approval, or executes (simulated executor in this version).
 */
import { AccStore } from "../ui/app/core/store";
import { AppStateKV } from "../ui/app/core/appStateKV";
import { requestAction } from "../ui/app/core/gateway";
import type { ActionRequest } from "../ui/app/core/model";

/** "0.8", 0.8 and "80%" → 0.8; anything else → undefined, which the policy treats as low confidence. */
function parseConfidence(v: unknown): number | undefined {
  if (typeof v === "number") return v;
  if (typeof v !== "string" || v.trim() === "") return undefined;
  const pct = v.trim().endsWith("%");
  const n = Number(v.trim().replace(/%$/, "").replace(",", "."));
  if (!Number.isFinite(n)) return undefined;
  return pct ? n / 100 : n;
}

export default async (input: Omit<ActionRequest, "confidence"> & { confidence?: number | string }) => {
  const store = new AccStore(new AppStateKV());
  // The Remediation Agent answers "action|target"; keep the workflow's target as the fallback.
  const [rawAction, rawTarget] = String(input.action ?? "").split("|");
  const action = rawAction.trim().toLowerCase() as ActionRequest["action"];
  const target = (rawTarget ?? "").trim().replace(/[`*]/g, "").slice(0, 120) || input.target;
  const req: ActionRequest = {
    ...input,
    action,
    target,
    environment: input.environment ?? "production",
    confidence: parseConfidence(input.confidence),
  };
  const out = await requestAction(store, req);
  return { outcome: out.outcome, level: "level" in out ? out.level : undefined, approvalId: out.outcome === "approval-requested" ? out.approval.id : undefined };
};
