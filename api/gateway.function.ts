/**
 * App function "gateway": the Action Gateway entry point for the UI.
 *   { op: "request", request: ActionRequest }                       → GatewayOutcome
 *   { op: "decide", approvalId, decision, decidedBy, comment? }      → Approval
 *   { op: "expire" }                                                 → { expired }
 * Workflows use the custom action "Request action through the ACC Action Gateway" instead.
 */
import { AccStore } from "../ui/app/core/store";
import { AppStateKV } from "../ui/app/core/appStateKV";
import { decideApproval, expireApprovals, requestAction } from "../ui/app/core/gateway";
import type { ActionRequest } from "../ui/app/core/model";

type Payload =
  | { op: "request"; request: ActionRequest }
  | { op: "decide"; approvalId: string; decision: "approved" | "rejected"; decidedBy?: string; comment?: string }
  | { op: "expire" };

export default async (payload: Payload) => {
  const store = new AccStore(new AppStateKV());
  try {
    if (payload?.op === "request") return { ok: true, data: await requestAction(store, payload.request) };
    if (payload?.op === "decide") {
      if (payload.decision !== "approved" && payload.decision !== "rejected") throw new Error("decision must be approved or rejected");
      const who = (payload.decidedBy ?? "").trim().slice(0, 80) || "Approver";
      return { ok: true, data: await decideApproval(store, payload.approvalId, payload.decision, who, (payload.comment ?? "").slice(0, 500)) };
    }
    if (payload?.op === "expire") return { ok: true, data: { expired: await expireApprovals(store) } };
    return { ok: false, error: "Unknown op" };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : String(e) };
  }
};
