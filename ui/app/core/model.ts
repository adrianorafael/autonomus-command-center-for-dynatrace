/**
 * Domain model of the Autonomous Command Center (ACC).
 *
 * Pure types: shared by the UI, the app functions (api/) and the custom workflow actions (actions/).
 * Official records (incident, problem, change) live in the customer's ITSM; ACC keeps only the
 * operational journal and references to those records. See specs/acc-core.md.
 */

/** Autonomy level of an action: L0 observe, L1 recommend, L2 execute after approval, L3 execute and inform. */
export type AutonomyLevel = "L0" | "L1" | "L2" | "L3";

export type Severity = "P1" | "P2" | "P3" | "P4" | "P5";

export type Lens = "NOC" | "SOC" | "BOC";

export type Environment = "production" | "staging" | "development";

export type IncidentStatus = "declared" | "investigating" | "mitigating" | "monitoring" | "resolved" | "closed";

/** Agent identifiers. Every ACC agent is a Dynatrace workflow with at least one Dynatrace Intelligence step. */
export type AgentId =
  | "incident-commander"
  | "sre-agent"
  | "slo-agent"
  | "governance-agent"
  | "postmortem-agent"
  | "coverage-agent"
  | "remediation-agent"
  | "external-agent";

/** Action types that can leave ACC. Every one goes through the Action Gateway. */
export type ActionType =
  | "annotate-problem"
  | "notify-owner"
  | "open-war-room"
  | "itsm-create-incident"
  | "itsm-update-incident"
  | "itsm-create-problem"
  | "itsm-create-change"
  | "feature-flag-off"
  | "rollback-deployment"
  | "restart-workload"
  | "scale-workload"
  | "freeze-deployments"
  | "unfreeze-deployments"
  | "create-bizevent-rule";

export type JournalKind =
  | "signal" // something observed by Dynatrace
  | "decision" // a person decided
  | "agent" // an agent did or concluded something
  | "hypothesis" // investigation hypothesis
  | "action" // an action went through the gateway
  | "approval" // an approval was requested or answered
  | "itsm" // an ITSM record changed
  | "comms"; // a message was sent

export interface JournalEntry {
  id: string;
  at: string; // ISO timestamp
  kind: JournalKind;
  actor: string; // agent id, "dynatrace", or a role (never a personal e-mail)
  text: string;
  level?: AutonomyLevel;
  ref?: string; // ITSM number, problem id, workflow execution id …
  confidence?: number; // 0..1 for hypotheses
}

export interface Hypothesis {
  id: string;
  agent: string;
  text: string;
  confidence: number; // 0..1
  status: "open" | "confirmed" | "discarded";
  evidence: string[];
}

export interface ItsmRefs {
  system: "servicenow" | "jira" | "none";
  incident?: string;
  problem?: string;
  changes?: string[];
  lastSyncAt?: string;
  syncError?: string;
}

export interface BusinessImpact {
  ordersAtRisk?: number;
  revenueAtRisk?: number; // in the scenario's currency unit, illustrative
  affectedUsers?: number;
  source: "bizevents" | "estimate" | "none";
}

export interface Incident {
  id: string; // ACC-YYYYMMDD-NNN
  problemId?: string; // Dynatrace problem event.id
  displayId?: string; // P-xxxx
  title: string;
  severity: Severity;
  lens: Lens;
  status: IncidentStatus;
  major: boolean;
  services: string[];
  environment: Environment;
  declaredAt: string;
  detectedAt?: string;
  mitigatedAt?: string;
  resolvedAt?: string;
  closedAt?: string;
  commander: string;
  hypotheses: Hypothesis[];
  journal: JournalEntry[];
  agents: { id: string; state: AgentRunState; note?: string }[];
  itsm: ItsmRefs;
  impact?: BusinessImpact;
  humanWarRoom?: { provider: "teams" | "meet" | "zoom" | "slack"; joinedRoles: string[]; open: boolean };
  postmortemId?: string;
  demo?: boolean;
}

export type AgentRunState = "idle" | "working" | "waiting" | "done" | "failed";

export interface ActionRequest {
  incidentId?: string;
  action: ActionType;
  environment: Environment;
  target: string; // service, flag key, pipeline …
  reason: string;
  requestedBy: string;
  params?: Record<string, string | number | boolean>;
  confidence?: number;
}

export type GatewayOutcome =
  | { outcome: "recorded"; level: "L0" | "L1"; entry: JournalEntry }
  | { outcome: "approval-requested"; level: "L2"; approval: Approval }
  | { outcome: "executed"; level: "L3"; result: ExecutionResult }
  | { outcome: "blocked"; reason: string };

export interface ExecutionResult {
  executor: "simulated" | "workflow";
  ok: boolean;
  message: string;
  at: string;
  verification?: "pending" | "passed" | "failed";
}

export type ApprovalStatus = "pending" | "approved" | "rejected" | "expired";

export interface Approval {
  id: string;
  incidentId?: string;
  request: ActionRequest;
  level: AutonomyLevel;
  risk: "low" | "medium" | "high";
  approverRole: string;
  channel: "app" | "slack" | "teams" | "email";
  requestedAt: string;
  expiresAt: string;
  status: ApprovalStatus;
  decidedAt?: string;
  decidedBy?: string; // display name or role, never an e-mail
  comment?: string;
  /** The decider's claim (also kept under claim:<approvalId>:<nonce>); of concurrent decisions the earliest claim executes. */
  claim?: string;
  execution?: ExecutionResult;
  demo?: boolean;
}

export interface PolicyRule {
  action: ActionType;
  production: AutonomyLevel;
  staging: AutonomyLevel;
  development: AutonomyLevel;
  approverRole: string;
  risk: "low" | "medium" | "high";
}

export interface AccConfig {
  version: 1;
  paused: boolean; // global pause: every action becomes L1 (recommend only)
  policy: PolicyRule[];
  majorIncident: { severities: Severity[]; minAffectedUsers: number };
  itsm: "servicenow" | "jira" | "none";
  approvalChannel: "app" | "slack" | "teams" | "email";
  approvalTimeoutMinutes: number;
  minConfidenceToAct: number; // 0..1
  maxInvestigationRounds: number;
  sloEvaluationMinutes: number;
  wallMode: { rotateSeconds: number };
  updatedAt?: string;
}

export interface SloStatus {
  id: string;
  name: string;
  target: number;
  warning?: number;
  value?: number; // compliance %
  errorBudget?: number; // remaining error budget in percentage points (API value)
  budgetRemainingPct?: number; // 0..100 share of the budget left
  burnRate?: number; // > 1 means the budget is consumed faster than allowed
  status: "SUCCESS" | "WARNING" | "FAILURE" | "ERROR" | "UNKNOWN";
  owner?: string;
  freeze?: "none" | "proposed" | "active";
  message?: string;
}

export interface SloSnapshot {
  evaluatedAt: string;
  slos: SloStatus[];
  summary?: string;
  source: "slo-api" | "demo";
}

export interface CoverageItem {
  scope: string; // service, host group, technology
  kind: "service" | "technology" | "frontend" | "host" | "bizevents" | "slo" | "ownership";
  covered: boolean;
  gap?: string;
  recommendation?: string;
  level: AutonomyLevel;
}

export interface CoverageSnapshot {
  evaluatedAt: string;
  score: number; // 0..100
  items: CoverageItem[];
  counts: Record<string, number>;
  summary?: string;
  source: "smartscape" | "demo";
}

export interface PostmortemAction {
  text: string;
  ownerRole: string;
  due: string;
  ref?: string;
  status: "open" | "done";
}

export interface Postmortem {
  id: string;
  incidentId: string;
  title: string;
  status: "draft" | "in-review" | "published";
  createdAt: string;
  createdBy: string;
  summary: string;
  impact: BusinessImpact & { failedOrders?: number; affectedSessions?: number };
  timeline: { at: string; text: string; key?: boolean }[];
  trigger: string;
  rootCause: string;
  factors: string[];
  wentWell: string[];
  wentWrong: string[];
  lucky: string[];
  actions: PostmortemAction[];
  suggestedBizevents: { name: string; why: string; source: string }[];
  timeToDetectSec?: number;
  timeToMitigateSec?: number;
  humanDecisions: number;
  demo?: boolean;
}

export interface AgentHeartbeat {
  id: AgentId;
  lastRunAt?: string;
  lastOutcome?: "success" | "error" | "skipped";
  lastMessage?: string;
  runs24h?: number;
}

export interface AgentHeartbeats {
  [id: string]: AgentHeartbeat;
}
