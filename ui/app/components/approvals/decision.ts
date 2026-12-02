/**
 * Deciding an approval from the UI. The decision goes to the Action Gateway (useAcc().decide), which claims the
 * approval, journals the decision before anything runs and executes on approval. Shared by the incident war room,
 * the approvals screen and the approval card.
 */
import { useState } from "react";
import { showToast } from "@dynatrace/strato-components/notifications";
import { getCurrentUserDetails } from "@dynatrace-sdk/app-environment";
import { useAcc } from "../../data/AccContext";
import { ACTION_LABELS } from "../../core/policy";
import type { ActionType, Approval } from "../../core/model";

/** Display name recorded as the decider. Never an e-mail. */
export function deciderName(): string {
  try {
    const n = getCurrentUserDetails().name;
    return n && !n.startsWith("dt.missing") ? n : "Reviewer (preview)";
  } catch {
    return "Reviewer (preview)";
  }
}

export function useDecision(a: Approval | undefined) {
  const { decide } = useAcc();
  const [busy, setBusy] = useState(false);
  const act = async (d: "approved" | "rejected") => {
    if (!a || busy) return;
    setBusy(true);
    try {
      await decide(a.id, d, deciderName());
      showToast({ type: d === "approved" ? "success" : "info", title: d === "approved" ? "Approved" : "Rejected", message: `${ACTION_LABELS[a.request.action]} · ${a.request.target}` });
    } catch (e) {
      showToast({ type: "critical", title: "Decision not recorded", message: e instanceof Error ? e.message : String(e) });
    } finally {
      setBusy(false);
    }
  };
  return { busy, act };
}

/** What kind of action this is, for the chip next to the level. */
export const ACTION_CATEGORY: Record<ActionType, string> = {
  "annotate-problem": "Communication",
  "notify-owner": "Communication",
  "open-war-room": "Communication",
  "itsm-create-incident": "ITSM",
  "itsm-update-incident": "ITSM",
  "itsm-create-problem": "ITSM",
  "itsm-create-change": "ITSM",
  "feature-flag-off": "Mitigation",
  "rollback-deployment": "Mitigation",
  "restart-workload": "Mitigation",
  "scale-workload": "Mitigation",
  "freeze-deployments": "Deployment freeze",
  "unfreeze-deployments": "Deployment freeze",
  "create-bizevent-rule": "Coverage",
};

/** How the effect of an action is undone. Product knowledge, not live data: shown as the suggested way back. */
export function undoText(a: Approval): string {
  const provider = typeof a.request.params?.provider === "string" ? a.request.params.provider : undefined;
  switch (a.request.action) {
    case "feature-flag-off":
      return `Turn the flag back on${provider ? ` in ${provider}` : ""}, the same way it was turned off.`;
    case "rollback-deployment":
      return "Redeploy the version that was rolled back.";
    case "scale-workload":
      return "Scale the workload back to its previous replica count.";
    case "restart-workload":
      return "Nothing to undo: a restart does not change configuration.";
    case "freeze-deployments":
      return "Unfreeze deployments, also through the Action Gateway.";
    case "unfreeze-deployments":
      return "Freeze deployments again, also through the Action Gateway.";
    default:
      return "No automatic way back. Correct it in the target system and record it in the ITSM.";
  }
}
