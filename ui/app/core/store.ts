/**
 * ACC storage on top of a small key-value port.
 *
 * Production: App State (one key per record, see AppStateKV). Offline preview and tests: MemoryKV.
 * Keys: config · incident:<id> · approval:<id> · postmortem:<id> · snapshot:slo · snapshot:coverage · heartbeats.
 * App State has a 400 KB limit per app, so journals are capped and closed incidents can be pruned.
 */
import type {
  AccConfig,
  AgentHeartbeat,
  AgentHeartbeats,
  AgentId,
  Approval,
  CoverageSnapshot,
  Incident,
  JournalEntry,
  Postmortem,
  SloSnapshot,
} from "./model";
import { normalizeConfig } from "./policy";

export interface KV {
  get(key: string): Promise<string | undefined>;
  set(key: string, value: string): Promise<void>;
  list(prefix: string): Promise<{ key: string; value: string }[]>;
  del(key: string): Promise<void>;
}

export class MemoryKV implements KV {
  private m = new Map<string, string>();
  get(key: string): Promise<string | undefined> {
    return Promise.resolve(this.m.get(key));
  }
  set(key: string, value: string): Promise<void> {
    this.m.set(key, value);
    return Promise.resolve();
  }
  list(prefix: string): Promise<{ key: string; value: string }[]> {
    return Promise.resolve([...this.m.entries()].filter(([k]) => k.startsWith(prefix)).map(([key, value]) => ({ key, value })));
  }
  del(key: string): Promise<void> {
    this.m.delete(key);
    return Promise.resolve();
  }
}

export const JOURNAL_CAP = 150;
export const TEXT_CAP = 1500;
export const HYPOTHESES_CAP = 20;
export const INCIDENT_BYTES = 48_000;

const parse = <T>(raw: string | undefined): T | undefined => {
  if (raw === undefined) return undefined;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return undefined;
  }
};

export class AccStore {
  constructor(readonly kv: KV) {}

  async getConfig(): Promise<AccConfig> {
    return normalizeConfig(parse<Partial<AccConfig>>(await this.kv.get("config")));
  }
  async saveConfig(c: AccConfig): Promise<void> {
    await this.kv.set("config", JSON.stringify({ ...c, updatedAt: new Date().toISOString() }));
  }

  async listIncidents(): Promise<Incident[]> {
    const rows = await this.kv.list("incident:");
    return rows
      .map((r) => parse<Incident>(r.value))
      .filter((i): i is Incident => !!i)
      .sort((a, b) => b.declaredAt.localeCompare(a.declaredAt));
  }
  async getIncident(id: string): Promise<Incident | undefined> {
    return parse<Incident>(await this.kv.get(`incident:${id}`));
  }
  async findIncidentByProblem(problemId: string): Promise<Incident | undefined> {
    return (await this.listIncidents()).find((i) => i.problemId === problemId);
  }
  async saveIncident(i: Incident): Promise<void> {
    // App State holds 400 KB per app: cap entries, the size of each text, and the incident as a whole.
    const cut = (t: string) => (t.length > TEXT_CAP ? `${t.slice(0, TEXT_CAP - 1)}…` : t);
    let journal = (i.journal.length > JOURNAL_CAP ? i.journal.slice(-JOURNAL_CAP) : i.journal).map((e) => ({ ...e, text: cut(e.text) }));
    const hypotheses = i.hypotheses.slice(-HYPOTHESES_CAP).map((h) => ({ ...h, text: cut(h.text) }));
    let body = JSON.stringify({ ...i, journal, hypotheses });
    while (body.length > INCIDENT_BYTES && journal.length > 10) {
      journal = journal.slice(Math.ceil(journal.length / 10));
      body = JSON.stringify({ ...i, journal, hypotheses });
    }
    await this.kv.set(`incident:${i.id}`, body);
  }
  async appendJournal(incidentId: string, entries: JournalEntry[]): Promise<Incident | undefined> {
    const inc = await this.getIncident(incidentId);
    if (!inc) return undefined;
    inc.journal = [...inc.journal, ...entries];
    await this.saveIncident(inc);
    return inc;
  }

  async listApprovals(): Promise<Approval[]> {
    const rows = await this.kv.list("approval:");
    return rows
      .map((r) => parse<Approval>(r.value))
      .filter((a): a is Approval => !!a)
      .sort((a, b) => b.requestedAt.localeCompare(a.requestedAt));
  }
  async getApproval(id: string): Promise<Approval | undefined> {
    return parse<Approval>(await this.kv.get(`approval:${id}`));
  }
  async saveApproval(a: Approval): Promise<void> {
    await this.kv.set(`approval:${a.id}`, JSON.stringify(a));
  }

  async listPostmortems(): Promise<Postmortem[]> {
    const rows = await this.kv.list("postmortem:");
    return rows
      .map((r) => parse<Postmortem>(r.value))
      .filter((p): p is Postmortem => !!p)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }
  async getPostmortem(id: string): Promise<Postmortem | undefined> {
    return parse<Postmortem>(await this.kv.get(`postmortem:${id}`));
  }
  async savePostmortem(p: Postmortem): Promise<void> {
    await this.kv.set(`postmortem:${p.id}`, JSON.stringify(p));
  }

  async getSloSnapshot(): Promise<SloSnapshot | undefined> {
    return parse<SloSnapshot>(await this.kv.get("snapshot:slo"));
  }
  async saveSloSnapshot(s: SloSnapshot): Promise<void> {
    await this.kv.set("snapshot:slo", JSON.stringify(s));
  }
  async getCoverageSnapshot(): Promise<CoverageSnapshot | undefined> {
    return parse<CoverageSnapshot>(await this.kv.get("snapshot:coverage"));
  }
  async saveCoverageSnapshot(s: CoverageSnapshot): Promise<void> {
    await this.kv.set("snapshot:coverage", JSON.stringify(s));
  }

  async getHeartbeats(): Promise<AgentHeartbeats> {
    return parse<AgentHeartbeats>(await this.kv.get("heartbeats")) ?? {};
  }
  async beat(id: AgentId, hb: Omit<AgentHeartbeat, "id">): Promise<void> {
    const all = await this.getHeartbeats();
    const prev = all[id];
    const today = (hb.lastRunAt ?? "").slice(0, 10);
    const sameDay = prev?.lastRunAt?.slice(0, 10) === today;
    all[id] = { id, ...hb, runs24h: (sameDay ? prev?.runs24h ?? 0 : 0) + 1 };
    await this.kv.set("heartbeats", JSON.stringify(all));
  }

  /** Removes every record flagged demo (incidents, approvals, post-mortems) and the demo snapshots. */
  async clearDemo(): Promise<number> {
    let n = 0;
    for (const prefix of ["incident:", "approval:", "postmortem:"]) {
      for (const r of await this.kv.list(prefix)) {
        const v = parse<{ demo?: boolean }>(r.value);
        if (v?.demo) {
          await this.kv.del(r.key);
          n++;
        }
      }
    }
    for (const key of ["snapshot:slo", "snapshot:coverage"]) {
      const v = parse<{ source?: string }>(await this.kv.get(key));
      if (v?.source === "demo") {
        await this.kv.del(key);
        n++;
      }
    }
    return n;
  }
}

let seq = 0;
/** Short, sortable, collision-resistant id: prefix + time + counter + random. */
export function newId(prefix: string, now = new Date()): string {
  seq = (seq + 1) % 1000;
  const t = now.toISOString().replace(/[-:TZ.]/g, "").slice(0, 14);
  const r = Math.floor(Math.random() * 46656)
    .toString(36)
    .padStart(3, "0");
  return `${prefix}-${t}-${String(seq).padStart(3, "0")}${r}`;
}
