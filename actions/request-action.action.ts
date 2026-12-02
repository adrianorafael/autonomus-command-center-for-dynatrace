/**
 * Custom workflow action "Request action through the ACC Action Gateway".
 * The only way an agent workflow asks for a side effect. The gateway applies the autonomy policy
 * and records, asks for approval, or executes (simulated executor in this version).
 */
import { AccStore } from "../ui/app/core/store";
import { AppStateKV } from "../ui/app/core/appStateKV";
import { requestAction } from "../ui/app/core/gateway";
import type { ActionRequest } from "../ui/app/core/model";

export default async (input: Omit<ActionRequest, "confidence"> & { confidence?: number | string }) => {
  const store = new AccStore(new AppStateKV());
  const req: ActionRequest = {
    ...input,
    environment: input.environment ?? "production",
    confidence: input.confidence === undefined || input.confidence === "" ? undefined : Number(input.confidence),
  };
  const out = await requestAction(store, req);
  return { outcome: out.outcome, level: "level" in out ? out.level : undefined, approvalId: out.outcome === "approval-requested" ? out.approval.id : undefined };
};
