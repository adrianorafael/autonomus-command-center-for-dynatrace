/**
 * Action Gateway service: the single exit for side-effecting actions.
 *
 * Every request is decided by policy (policy.ts), written to the incident journal BEFORE anything
 * runs (audit first), and then recorded, sent for approval, or executed. In this version the
 * executor is simulated: the whole policy, approval, journal and audit path is real, only the final
 * effect on the target system is not. See specs/acc-core.md § Action Gateway.
 */
import type {
  ActionRequest,
  Approval,
  ExecutionResult,
  GatewayOutcome,
  JournalEntry,
} from "./model";
import { ACTION_LABELS, decide, ruleFor } from "./policy";
import { AccStore, CLAIM_TTL_MS, newId } from "./store";

export type Executor = (req: ActionRequest) => Promise<ExecutionResult>;

/** Simulated executor: no external call. ITSM numbers are deterministic placeholders marked as simulated. */
export const simulatedExecutor: Executor = (req) =>
  Promise.resolve({
  executor: "simulated",
  ok: true,
  message: `${ACTION_LABELS[req.action]} on ${req.target} (simulated executor: no change was made to the target system).`,
  at: new Date().toISOString(),
  verification: "pending",
  });

const entry = (e: Omit<JournalEntry, "id" | "at">, at = new Date()): JournalEntry => ({
  id: newId("j", at),
  at: at.toISOString(),
  ...e,
});

export async function requestAction(
  store: AccStore,
  req: ActionRequest,
  execute: Executor = simulatedExecutor,
  now = new Date(),
): Promise<GatewayOutcome> {
  const config = await store.getConfig();
  // The environment decides the autonomy level, so it is taken from the incident, never from the caller.
  const ENVS = ["production", "staging", "development"];
  const inc = req.incidentId ? await store.getIncident(req.incidentId) : undefined;
  req = { ...req, environment: (inc?.environment ?? (ENVS.includes(req.environment) ? req.environment : "production")) };
  const d = decide(config, req);
  const label = ACTION_LABELS[req.action] ?? req.action;
  const journal = (e: JournalEntry) => (req.incidentId ? store.appendJournal(req.incidentId, [e]) : Promise.resolve(undefined));

  if (d.effective === "block") {
    await journal(entry({ kind: "action", actor: "action-gateway", text: `Blocked: ${label}. ${d.why}` }, now));
    return { outcome: "blocked", reason: d.why };
  }

  if (d.effective === "record") {
    // The same recommendation is written once per incident (a pause would otherwise flood the journal).
    const text = `Recommends: ${label} on ${req.target}.`;
    const already = inc?.journal.some((x) => x.text.startsWith(text));
    if (already) return { outcome: "recorded", level: d.level as "L0" | "L1", entry: inc!.journal.find((x) => x.text.startsWith(text))! };
    const e = entry(
      { kind: "agent", actor: String(req.requestedBy), level: d.level, text: `Recommends: ${label} on ${req.target}. ${req.reason}` },
      now,
    );
    await journal(e);
    return { outcome: "recorded", level: d.level as "L0" | "L1", entry: e };
  }

  if (d.effective === "approve") {
    // One open request per action and target: concurrent agent runs must not ask the approver twice.
    const open = (await store.listApprovals()).find(
      (x) => x.status === "pending" && x.request.action === req.action && x.request.target === req.target && x.request.environment === req.environment,
    );
    if (open) {
      if (req.incidentId && open.incidentId !== req.incidentId) {
        await journal(entry({ kind: "approval", actor: "action-gateway", level: "L2", ref: open.id, text: `Same request already waiting for approval (${open.id}): ${label} on ${req.target}.` }, now));
      }
      return { outcome: "approval-requested", level: "L2", approval: open };
    }
    const r = ruleFor(config, req.action);
    const approval: Approval = {
      id: newId("APR", now),
      incidentId: req.incidentId,
      request: req,
      level: "L2",
      risk: r.risk,
      approverRole: r.approverRole === "—" ? "Operations lead" : r.approverRole,
      channel: config.approvalChannel,
      requestedAt: now.toISOString(),
      expiresAt: new Date(now.getTime() + config.approvalTimeoutMinutes * 60_000).toISOString(),
      status: "pending",
    };
    await store.saveApproval(approval);
    await journal(
      entry(
        {
          kind: "approval",
          actor: "action-gateway",
          level: "L2",
          ref: approval.id,
          text: `Approval requested from ${approval.approverRole}: ${label} on ${req.target}. ${d.why}`,
        },
        now,
      ),
    );
    return { outcome: "approval-requested", level: "L2", approval };
  }

  // L3: audit first, then execute, then inform.
  await journal(entry({ kind: "action", actor: "action-gateway", level: "L3", text: `Executing: ${label} on ${req.target}.` }, now));
  const result = await execute(req);
  if (result.ok) await applyEffects(store, req, String(req.requestedBy), now);
  await journal(
    entry({ kind: "action", actor: "action-gateway", level: "L3", text: result.ok ? `Done: ${result.message}` : `Failed: ${result.message}` }),
  );
  return { outcome: "executed", level: "L3", result };
}

const isClaim = (c: string | undefined): c is string => !!c && /^\d{15}-/.test(c);

/**
 * Pending, or "approved" without an execution for longer than a claim lives: a decider that stopped between its
 * decision and the executor (or a write lost to App State) must not leave the request stuck forever.
 */
function decidable(a: Approval, now: Date): boolean {
  if (a.status === "pending") return true;
  return a.status === "approved" && !a.execution && now.getTime() - Date.parse(a.decidedAt ?? "") > CLAIM_TTL_MS;
}

export async function decideApproval(
  store: AccStore,
  approvalId: string,
  decision: "approved" | "rejected",
  decidedBy: string,
  comment = "",
  execute: Executor = simulatedExecutor,
  now = new Date(),
): Promise<Approval> {
  const a = await store.getApproval(approvalId);
  if (!a) throw new Error(`Approval ${approvalId} not found`);
  if (!decidable(a, now)) throw new Error(`Approval ${approvalId} is already ${a.status}`);
  const label = ACTION_LABELS[a.request.action] ?? a.request.action;
  const log = (e: JournalEntry) => (a.incidentId ? store.appendJournal(a.incidentId, [e]) : Promise.resolve(undefined));
  if (new Date(a.expiresAt).getTime() < now.getTime()) {
    a.status = "expired";
    await store.saveApproval(a);
    await releaseProposal(store, a.request);
    await log(entry({ kind: "approval", actor: "action-gateway", ref: a.id, text: `Expired without a decision: ${label} on ${a.request.target}. Nothing was executed.` }, now));
    throw new Error(`Approval ${approvalId} expired at ${a.expiresAt}`);
  }
  // Approving re-checks the policy as it is now: a pause, or a rule lowered to L0/L1, stops the execution.
  if (decision === "approved") {
    const now2 = decide(await store.getConfig(), a.request);
    if (now2.effective === "record" || now2.effective === "block") throw new Error(`Cannot approve ${approvalId}: ${now2.why}`);
  }
  // Claim the approval before anything runs. App State has no compare-and-set and a read right after a write may
  // return the previous value, so: each attempt writes its own claim key (no attempt overwrites another) and the
  // earliest live claim wins; it re-reads the approval, so a decision arriving after another one finished is refused.
  // A read-back that lags is never taken as a conflict; only a different claim is. If this attempt loses after it
  // wrote its decision, the approval goes back to pending, so a failed decision never leaves "approved" unexecuted.
  const lost = () => new Error(`Approval ${approvalId} was decided by someone else at the same time`);
  const claim = await store.addClaim(approvalId, now);
  if (!(await store.isFirstClaim(approvalId, claim, now))) throw lost();
  const fresh = (await store.getApproval(approvalId)) ?? a;
  // A decision by a later claim that has not executed yet is taken over: the earliest claim wins.
  const laterUnexecuted = isClaim(fresh.claim) && fresh.claim > claim && !fresh.execution;
  if (!decidable(fresh, now) && !laterUnexecuted) throw new Error(`Approval ${approvalId} is already ${fresh.status}`);
  a.status = decision;
  a.decidedAt = now.toISOString();
  a.decidedBy = decidedBy;
  a.comment = comment || undefined;
  a.claim = claim;
  await store.saveApproval(a);
  const back = await store.readBackApproval(approvalId, claim, fresh.claim);
  const beaten = back !== "ours" && !(isClaim(back.claim) && back.claim > claim && !back.execution);
  if (beaten || !(await store.isFirstClaim(approvalId, claim, now))) {
    const cur = await store.getApproval(approvalId);
    if (cur?.claim === claim && !cur.execution) {
      await store.saveApproval({ ...cur, status: "pending", decidedAt: undefined, decidedBy: undefined, comment: undefined, claim: undefined });
    }
    throw lost();
  }
  await log(
    entry(
      {
        kind: "decision",
        actor: decidedBy,
        ref: a.id,
        text: `${decision === "approved" ? "Approved" : "Rejected"}: ${label} on ${a.request.target}.${comment ? ` “${comment}”` : ""}`,
      },
      now,
    ),
  );
  if (decision === "approved") {
    try {
      a.execution = await execute(a.request);
    } catch (e) {
      a.execution = { executor: "simulated", ok: false, message: e instanceof Error ? e.message : String(e), at: new Date().toISOString(), verification: "failed" };
    }
    await log(
      entry({
        kind: "action",
        actor: "action-gateway",
        level: "L2",
        ref: a.id,
        text: a.execution.ok ? `Done: ${a.execution.message}` : `Failed: ${a.execution.message}`,
      }),
    );
  }
  await store.saveApproval(a);
  if (decision === "approved" && a.execution?.ok) await applyEffects(store, a.request, decidedBy, now);
  if (decision === "rejected") await releaseProposal(store, a.request);
  return a;
}

/**
 * Bookkeeping after an action ran: a mitigation moves its incident to "monitoring" and marks the remediation
 * agent done; a freeze or unfreeze updates the SLO snapshot. Pure state, no external call.
 */
export async function applyEffects(store: AccStore, req: ActionRequest, actor: string, now = new Date()): Promise<void> {
  const mitigations = new Set(["feature-flag-off", "rollback-deployment", "restart-workload", "scale-workload"]);
  if (req.incidentId && mitigations.has(req.action)) {
    await store.updateIncident(req.incidentId, (inc) => {
      if (!(inc.status === "declared" || inc.status === "investigating" || inc.status === "mitigating")) return;
      inc.status = "monitoring";
      inc.mitigatedAt = inc.mitigatedAt ?? now.toISOString();
      inc.agents = inc.agents.map((x) => (x.id === "remediation-agent" ? { ...x, state: "done", note: "Mitigation executed" } : x));
      inc.journal.push(entry({ kind: "agent", actor: "incident-commander", text: `Status → monitoring recovery after “${ACTION_LABELS[req.action]}” approved by ${actor}.` }, now));
    });
  }
  if (req.action === "freeze-deployments" || req.action === "unfreeze-deployments") {
    const snap = await store.getSloSnapshot();
    if (snap) {
      const freeze = req.action === "freeze-deployments" ? "active" : "none";
      await store.saveSloSnapshot({ ...snap, slos: snap.slos.map((x) => (x.name === req.target || x.id === req.target ? { ...x, freeze } : x)) });
    }
  }
}

/** Marks pending approvals past their deadline as expired. Returns how many changed. */
export async function expireApprovals(store: AccStore, now = new Date()): Promise<number> {
  let n = 0;
  for (const a of await store.listApprovals()) {
    if (a.status === "pending" && new Date(a.expiresAt).getTime() < now.getTime()) {
      a.status = "expired";
      await store.saveApproval(a);
      await releaseProposal(store, a.request);
      if (a.incidentId) {
        await store.appendJournal(a.incidentId, [
          entry({ kind: "approval", actor: "action-gateway", ref: a.id, text: `Expired without a decision: ${ACTION_LABELS[a.request.action] ?? a.request.action} on ${a.request.target}. Nothing was executed.` }, now),
        ]);
      }
      n++;
    }
  }
  return n;
}

/**
 * An incident that is resolved or closed withdraws its pending approvals: each is closed as expired, with a journal
 * note, and nothing is executed. Returns how many were withdrawn.
 */
export async function withdrawApprovals(store: AccStore, incidentId: string, why: "resolved" | "closed" = "resolved", now = new Date()): Promise<number> {
  let n = 0;
  for (const a of await store.listApprovals()) {
    if (a.incidentId !== incidentId || a.status !== "pending") continue;
    a.status = "expired";
    a.decidedAt = now.toISOString();
    a.decidedBy = "action-gateway";
    a.comment = `Incident ${why}; request withdrawn.`;
    await store.saveApproval(a);
    await releaseProposal(store, a.request);
    await store.appendJournal(incidentId, [
      entry({ kind: "approval", actor: "action-gateway", ref: a.id, text: `Incident ${why}; request withdrawn: ${ACTION_LABELS[a.request.action] ?? a.request.action} on ${a.request.target}. Nothing was executed.` }, now),
    ]);
    n++;
  }
  return n;
}

/** A freeze proposal that was rejected or expired is released, so the SLO Agent may propose again later. */
async function releaseProposal(store: AccStore, req: ActionRequest): Promise<void> {
  if (req.action !== "freeze-deployments") return;
  const snap = await store.getSloSnapshot();
  if (!snap) return;
  await store.saveSloSnapshot({ ...snap, slos: snap.slos.map((x) => ((x.name === req.target || x.id === req.target) && x.freeze === "proposed" ? { ...x, freeze: "none" } : x)) });
}
