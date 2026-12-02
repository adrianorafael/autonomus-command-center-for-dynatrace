/**
 * Custom workflow action "Run an ACC agent step".
 *   step: "slo"        → SLO Agent: evaluates every SLO, stores the snapshot, proposes freezes (L2)
 *   step: "coverage"   → Coverage Agent: smartscape + business events + SLO counts → gaps
 *   step: "governance" → Governance Agent: ITSM incident for every open incident
 *   step: "postmortem" → Post-mortem Agent: drafts the next pending post-mortem, returns its journal
 * The result's `summary` / `context` feeds the next prompt-generative-ai task.
 */
import { AccStore } from "../ui/app/core/store";
import { AppStateKV } from "../ui/app/core/appStateKV";
import { evaluateSlos, postmortemContext, scanCoverage, syncGovernance } from "../ui/app/core/evaluate";
import type { AgentId } from "../ui/app/core/model";

const AGENT: Record<string, AgentId> = { slo: "slo-agent", coverage: "coverage-agent", governance: "governance-agent", postmortem: "postmortem-agent" };

export default async (input: { step: "slo" | "coverage" | "governance" | "postmortem" }) => {
  const store = new AccStore(new AppStateKV());
  const agent = AGENT[input?.step];
  if (!agent) throw new Error(`Unknown step ${String(input?.step)}`);
  try {
    const r =
      input.step === "slo" ? await evaluateSlos(store) : input.step === "coverage" ? await scanCoverage(store) : input.step === "governance" ? await syncGovernance(store) : await postmortemContext(store);
    await store.beat(agent, { lastRunAt: new Date().toISOString(), lastOutcome: "success", lastMessage: JSON.stringify(r).slice(0, 160) });
    return r;
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    await store.beat(agent, { lastRunAt: new Date().toISOString(), lastOutcome: "error", lastMessage: msg.slice(0, 200) });
    throw e;
  }
};
