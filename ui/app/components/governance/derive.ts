/**
 * Pure derivation of the ITIL governance view from ACC data. ACC is not the ITSM: everything here is a
 * reference that ACC already holds (incident.itsm, ITSM journal entries, post-mortem action records,
 * gateway approvals). Nothing is invented: a field the model does not carry is simply not returned.
 */
import type { Approval, Incident, JournalEntry, Postmortem } from "../../core/model";

const CHG = /\bCHG\d+\b/g;
const PRB = /\bPRB\d+\b/g;
const OPEN = new Set(["declared", "investigating", "mitigating", "monitoring"]);
const SEV_RANK = { P1: 1, P2: 2, P3: 3, P4: 4, P5: 5 } as const;
const DAY = 86_400_000;

export interface IncidentRecord {
  /** ITSM incident number; undefined while the Governance Agent has not created it yet. */
  number?: string;
  inc: Incident;
  /** ITSM-kind entries in the ACC journal of this incident. */
  itsmEntries: number;
  linkedChanges: string[];
  linkedProblem?: string;
}

export interface LinkedRecord {
  number: string;
  incidents: Incident[];
  postmortems: Postmortem[];
  /** Corrective actions of post-mortems that point to this record. */
  actions: number;
  /** Newest journal entry whose ref is this record, if any. */
  note?: JournalEntry;
}

export interface ProblemCandidate {
  key: string;
  inc: Incident;
  text: string;
  at: string;
  source: "approval" | "recommendation";
}

export interface SyncEntry {
  id: string;
  at: string;
  text: string;
  ref?: string;
  actor: string;
  outbound: boolean;
  incidentId: string;
}

export interface Recurrence {
  service: string;
  count: number;
  incidents: Incident[];
}

export interface Governance {
  system: "servicenow" | "jira" | "none";
  lastSyncAt?: string;
  syncErrors: Incident[];
  itsmEntries24h: number;
  incidents: IncidentRecord[];
  openIncidentRecords: number;
  changes: LinkedRecord[];
  problems: LinkedRecord[];
  candidates: ProblemCandidate[];
  log: SyncEntry[];
  recurrence: Recurrence[];
  defaultFocus?: string;
}

const refsIn = (s: string | undefined, re: RegExp): string[] => (s ? Array.from(s.matchAll(re), (m) => m[0]) : []);

function upsert(map: Map<string, LinkedRecord>, number: string): LinkedRecord {
  let r = map.get(number);
  if (!r) {
    r = { number, incidents: [], postmortems: [], actions: 0 };
    map.set(number, r);
  }
  return r;
}

const addUnique = <T>(list: T[], v: T | undefined) => {
  if (v !== undefined && !list.includes(v)) list.push(v);
};

export function deriveGovernance(
  incidents: Incident[],
  postmortems: Postmortem[],
  approvals: Approval[],
  configured: "servicenow" | "jira" | "none",
  now = Date.now(),
): Governance {
  const byId = new Map(incidents.map((i) => [i.id, i]));
  const changes = new Map<string, LinkedRecord>();
  const problems = new Map<string, LinkedRecord>();
  const log: SyncEntry[] = [];

  for (const inc of incidents) {
    for (const c of inc.itsm.changes ?? []) addUnique(upsert(changes, c).incidents, inc);
    if (inc.itsm.problem) addUnique(upsert(problems, inc.itsm.problem).incidents, inc);
    for (const e of inc.journal) {
      if (e.kind !== "itsm") continue;
      log.push({ id: e.id, at: e.at, text: e.text, ref: e.ref, actor: e.actor, outbound: e.actor === "governance-agent" || e.actor === "action-gateway", incidentId: inc.id });
      for (const c of refsIn(e.ref, CHG)) addUnique(upsert(changes, c).incidents, inc);
      for (const p of refsIn(e.ref, PRB)) addUnique(upsert(problems, p).incidents, inc);
    }
  }

  for (const pm of postmortems) {
    const inc = byId.get(pm.incidentId);
    for (const a of pm.actions) {
      for (const [re, map] of [
        [CHG, changes],
        [PRB, problems],
      ] as const) {
        for (const n of refsIn(a.ref, re)) {
          const r = upsert(map, n);
          addUnique(r.postmortems, pm);
          addUnique(r.incidents, inc);
          r.actions += 1;
        }
      }
    }
  }

  // Attach the newest journal note that names each record.
  const byNewest = [...log].sort((a, b) => b.at.localeCompare(a.at));
  for (const map of [changes, problems]) {
    for (const r of map.values()) {
      const hit = byNewest.find((e) => e.ref?.includes(r.number));
      if (hit) {
        const inc = byId.get(hit.incidentId);
        r.note = inc?.journal.find((j) => j.id === hit.id);
      }
    }
  }

  // Problem candidates come only from real gateway artefacts, never from a UI heuristic.
  const candidates: ProblemCandidate[] = [];
  for (const a of approvals) {
    const inc = a.incidentId ? byId.get(a.incidentId) : undefined;
    if (inc && a.request.action === "itsm-create-problem" && a.status === "pending") {
      candidates.push({ key: a.id, inc, text: a.request.reason, at: a.requestedAt, source: "approval" });
    }
  }
  for (const inc of incidents) {
    for (const e of inc.journal) {
      if (e.text.startsWith("Recommends: Create the ITSM problem") && !inc.itsm.problem) {
        candidates.push({ key: e.id, inc, text: e.text, at: e.at, source: "recommendation" });
      }
    }
  }

  const records: IncidentRecord[] = incidents
    .map((inc) => ({
      number: inc.itsm.incident,
      inc,
      itsmEntries: inc.journal.filter((e) => e.kind === "itsm").length,
      linkedChanges: [...changes.values()].filter((c) => c.incidents.includes(inc)).map((c) => c.number),
      linkedProblem: inc.itsm.problem ?? [...problems.values()].find((p) => p.incidents.includes(inc))?.number,
    }))
    .sort((a, b) => Number(OPEN.has(b.inc.status)) - Number(OPEN.has(a.inc.status)) || SEV_RANK[a.inc.severity] - SEV_RANK[b.inc.severity] || b.inc.declaredAt.localeCompare(a.inc.declaredAt));

  const counts = new Map<string, Incident[]>();
  for (const inc of incidents) {
    if (now - new Date(inc.declaredAt).getTime() > 30 * DAY) continue;
    for (const s of inc.services) counts.set(s, [...(counts.get(s) ?? []), inc]);
  }
  const recurrence = [...counts.entries()]
    .map(([service, list]) => ({ service, count: list.length, incidents: list }))
    .sort((a, b) => b.count - a.count || a.service.localeCompare(b.service))
    .slice(0, 5);

  const syncs = incidents.map((i) => i.itsm.lastSyncAt).filter((s): s is string => !!s);
  const systems = incidents.map((i) => i.itsm.system).filter((s) => s !== "none");
  const focus = records.find((r) => r.number && OPEN.has(r.inc.status)) ?? records.find((r) => r.number);

  return {
    system: configured !== "none" ? configured : (systems[0] ?? "none"),
    lastSyncAt: syncs.sort().at(-1),
    syncErrors: incidents.filter((i) => i.itsm.syncError),
    itsmEntries24h: log.filter((e) => now - new Date(e.at).getTime() <= DAY).length,
    incidents: records,
    openIncidentRecords: records.filter((r) => r.number && OPEN.has(r.inc.status)).length,
    changes: [...changes.values()].sort((a, b) => b.number.localeCompare(a.number)),
    problems: [...problems.values()].sort((a, b) => b.number.localeCompare(a.number)),
    candidates,
    log: byNewest,
    recurrence,
    defaultFocus: focus?.inc.id,
  };
}

export const ITSM_NAME = { servicenow: "ServiceNow", jira: "Jira Service Management", none: "No ITSM" } as const;

/** Linked records sort first so the focused incident's trio lines up on the first row (common fate). */
export function focusFirst<T>(list: T[], isLinked: (t: T) => boolean): T[] {
  return [...list.filter(isLinked), ...list.filter((t) => !isLinked(t))];
}
