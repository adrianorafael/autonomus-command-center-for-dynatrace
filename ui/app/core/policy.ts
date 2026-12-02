/**
 * Autonomy policy and the Action Gateway decision.
 *
 * The gateway is the only exit for side-effecting actions. It resolves the autonomy level from
 * action type × environment, applies the global pause and the minimum confidence, and returns what
 * must happen: record (L0/L1), ask for approval (L2) or execute and inform (L3).
 */
import type { AccConfig, ActionRequest, ActionType, AutonomyLevel, Environment, PolicyRule } from "./model";

export const ACTION_LABELS: Record<ActionType, string> = {
  "annotate-problem": "Annotate the Dynatrace problem",
  "notify-owner": "Notify the service owner",
  "open-war-room": "Open the human war room",
  "itsm-create-incident": "Create the ITSM incident",
  "itsm-update-incident": "Update the ITSM incident",
  "itsm-create-problem": "Create the ITSM problem",
  "itsm-create-change": "Create the ITSM change",
  "feature-flag-off": "Turn a feature flag off",
  "rollback-deployment": "Roll back a deployment",
  "restart-workload": "Restart a workload",
  "scale-workload": "Scale a workload",
  "freeze-deployments": "Freeze deployments",
  "unfreeze-deployments": "Lift a deployment freeze",
  "create-bizevent-rule": "Create a business event capture rule",
};

const rule = (
  action: ActionType,
  production: AutonomyLevel,
  staging: AutonomyLevel,
  development: AutonomyLevel,
  approverRole: string,
  risk: PolicyRule["risk"],
): PolicyRule => ({ action, production, staging, development, approverRole, risk });

/** Default policy from the blueprint, section 3. Production side effects on systems stay at L2 in the first quarter. */
export const DEFAULT_POLICY: PolicyRule[] = [
  rule("annotate-problem", "L3", "L3", "L3", "—", "low"),
  rule("notify-owner", "L3", "L3", "L3", "—", "low"),
  rule("open-war-room", "L3", "L3", "L3", "—", "low"),
  rule("itsm-create-incident", "L3", "L3", "L3", "—", "low"),
  rule("itsm-update-incident", "L3", "L3", "L3", "—", "low"),
  rule("itsm-create-problem", "L3", "L3", "L3", "Problem manager", "low"),
  rule("itsm-create-change", "L2", "L3", "L3", "Change manager", "medium"),
  rule("feature-flag-off", "L2", "L3", "L3", "Application owner", "medium"),
  rule("rollback-deployment", "L2", "L2", "L3", "Application owner", "high"),
  rule("restart-workload", "L2", "L3", "L3", "Platform on-call", "medium"),
  rule("scale-workload", "L2", "L3", "L3", "Platform on-call", "medium"),
  rule("freeze-deployments", "L2", "L2", "L3", "Application owner", "high"),
  rule("unfreeze-deployments", "L3", "L3", "L3", "—", "low"),
  rule("create-bizevent-rule", "L1", "L2", "L3", "Observability lead", "low"),
];

export const DEFAULT_CONFIG: AccConfig = {
  version: 1,
  paused: false,
  policy: DEFAULT_POLICY,
  majorIncident: { severities: ["P1", "P2"], minAffectedUsers: 500 },
  itsm: "servicenow",
  approvalChannel: "app",
  approvalTimeoutMinutes: 60,
  minConfidenceToAct: 0.8,
  maxInvestigationRounds: 3,
  sloEvaluationMinutes: 30,
  wallMode: { rotateSeconds: 20 },
};

/** Merges a stored config over the defaults, so a config written by an older version stays valid. */
export function normalizeConfig(stored: Partial<AccConfig> | undefined): AccConfig {
  if (!stored) return { ...DEFAULT_CONFIG };
  const policy = DEFAULT_POLICY.map((d) => {
    const s = stored.policy?.find((p) => p.action === d.action);
    return s ? { ...d, ...s } : d;
  });
  return {
    ...DEFAULT_CONFIG,
    ...stored,
    policy,
    majorIncident: { ...DEFAULT_CONFIG.majorIncident, ...(stored.majorIncident ?? {}) },
    wallMode: { ...DEFAULT_CONFIG.wallMode, ...(stored.wallMode ?? {}) },
    version: 1,
  };
}

export function levelFor(config: AccConfig, action: ActionType, env: Environment): AutonomyLevel {
  const r = config.policy.find((p) => p.action === action);
  return r ? r[env] : "L1";
}

export function ruleFor(config: AccConfig, action: ActionType): PolicyRule {
  return config.policy.find((p) => p.action === action) ?? rule(action, "L1", "L1", "L1", "Operations lead", "high");
}

export interface GatewayDecision {
  level: AutonomyLevel;
  effective: "record" | "approve" | "execute" | "block";
  why: string;
}

/**
 * Decides what the gateway does with a request. Pure: no I/O, fully unit-tested.
 *  - global pause → every request is downgraded to L1 (recommendation only);
 *  - confidence below the minimum → an L3 action needs approval, an L2 stays L2;
 *  - unknown target → blocked.
 */
export function decide(config: AccConfig, req: ActionRequest): GatewayDecision {
  if (!Object.prototype.hasOwnProperty.call(ACTION_LABELS, req.action)) {
    return { level: "L1", effective: "record", why: `“${String(req.action)}” is not in the action catalog, so it is recorded as a recommendation.` };
  }
  if (!req.target || req.target.trim() === "") {
    return { level: "L0", effective: "block", why: "The request has no target." };
  }
  const configured = levelFor(config, req.action, req.environment);
  if (config.paused) {
    return { level: "L1", effective: "record", why: "ACC is paused: actions are recorded as recommendations." };
  }
  if (configured === "L0" || configured === "L1") {
    return { level: configured, effective: "record", why: `Policy sets ${configured} for ${req.action} in ${req.environment}.` };
  }
  // A confidence that is missing or not a number in [0, 1] is treated as low: only a sure agent may act alone.
  const c = req.confidence;
  const lowConfidence = typeof c !== "number" || !Number.isFinite(c) || c < 0 || c > 1 || c < config.minConfidenceToAct;
  if (configured === "L3" && !lowConfidence) {
    return { level: "L3", effective: "execute", why: `Policy sets L3 for ${req.action} in ${req.environment}.` };
  }
  return {
    level: "L2",
    effective: "approve",
    why:
      configured === "L3"
        ? typeof c === "number" && Number.isFinite(c) && c >= 0 && c <= 1
          ? `Confidence ${Math.round(c * 100)}% is below the ${Math.round(config.minConfidenceToAct * 100)}% minimum, so a person approves.`
          : `Confidence is missing or not between 0 and 1, so a person approves.`
        : `Policy sets L2 for ${req.action} in ${req.environment}.`,
  };
}

export const LEVEL_TEXT: Record<AutonomyLevel, { name: string; short: string }> = {
  L0: { name: "Observe", short: "observes" },
  L1: { name: "Recommend", short: "recommends" },
  L2: { name: "Execute with approval", short: "asks, then acts" },
  L3: { name: "Execute and inform", short: "acts, then informs" },
};
