/**
 * ACC storage on top of a small key-value port.
 *
 * Production: App State (one key per record, see AppStateKV). Offline preview and tests: MemoryKV.
 * Keys: config · incident:<id> · journal:<incidentId>:<entryId> · approval:<id> · claim:<approvalId>:<nonce> ·
 * postmortem:<id> · snapshot:slo · snapshot:coverage · heartbeat:<agentId> (legacy: heartbeats).
 *
 * App State has no compare-and-set (no version, ETag or conditional write: setAppState is a plain PUT), and a read
 * right after a write can return the previous value. So the store avoids read-modify-write on shared keys: each
 * journal entry and each heartbeat is its own key, incident fields change through updateIncident (re-read, apply,
 * write with a revision, read back; re-apply only when a different writer is seen, a stale read is waited out), and an
 * approval is decided through create-only claim keys.
 * App State has a 400 KB limit per app, so journals are capped by count and bytes and pruned on write.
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
  /** Every key that starts with prefix. The App State filter is case-insensitive, so the store re-checks the prefix. */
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

export interface StoreOptions {
  /** Wait between read-backs that still return the previous value (App State is not read-after-write consistent). */
  retryDelayMs?: number;
}

export const JOURNAL_CAP = 150;
export const TEXT_CAP = 1500;
export const HYPOTHESES_CAP = 20;
/** Budget for one incident in App State: its body plus all its journal keys. */
export const INCIDENT_BYTES = 48_000;
/** Journal share of the budget. Fixed, so that concurrent pruners agree on which entries to keep. */
export const JOURNAL_BYTES = 32_000;
/** Entries always kept, whatever their size (each text is capped at TEXT_CAP). */
const JOURNAL_MIN = 10;
const BODY_BYTES = INCIDENT_BYTES - JOURNAL_BYTES;
const UPDATE_ATTEMPTS = 4;
const READ_BACK_TRIES = 3;
/** A claim older than this is ignored, so a decider that died after claiming does not block the approval. */
export const CLAIM_TTL_MS = 120_000;

const parse = <T>(raw: string | undefined): T | undefined => {
  if (raw === undefined) return undefined;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return undefined;
  }
};

const cut = (t: string) => (t.length > TEXT_CAP ? `${t.slice(0, TEXT_CAP - 1)}…` : t);
const nonce = () => `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
let writeSeq = 0;
/** Write order of a journal entry: time, then a counter (callers may stamp entries with an earlier `at`). */
const writeOrder = () => `${String(Date.now()).padStart(15, "0")}-${String((writeSeq = (writeSeq + 1) % 1_000_000)).padStart(6, "0")}`;
/** Legacy inline entries sort before every keyed entry, in their array order. */
const inlineOrder = (i: number) => `!${String(i).padStart(6, "0")}`;
const journalPrefix = (incidentId: string) => `journal:${incidentId}:`;
const journalKey = (incidentId: string, entryId: string) => `${journalPrefix(incidentId)}${entryId}`;

/** What incident:<id> holds: the incident (journal empty once migrated) and its revision lineage. */
type StoredIncident = Incident & { _rev?: string; _revs?: string[] };
/** A journal entry with its write order. */
interface Item {
  e: JournalEntry;
  w: string;
}

/**
 * The entries to keep, oldest first: the newest contiguous run within JOURNAL_CAP and JOURNAL_BYTES (at least
 * JOURNAL_MIN). Adding entries can only push older ones out, so concurrent pruners never delete an entry to keep.
 */
function keepNewest(incidentId: string, items: Item[]): Item[] {
  const sorted = [...items].sort((a, b) => a.w.localeCompare(b.w) || a.e.id.localeCompare(b.e.id));
  const kept: Item[] = [];
  let bytes = 0;
  for (let i = sorted.length - 1; i >= 0 && kept.length < JOURNAL_CAP; i--) {
    const size = journalKey(incidentId, sorted[i].e.id).length + JSON.stringify(sorted[i].e).length + 30;
    if (bytes + size > JOURNAL_BYTES && kept.length >= JOURNAL_MIN) break;
    bytes += size;
    kept.push(sorted[i]);
  }
  return kept.reverse();
}

/** Inline (0.3.5 and older) and keyed entries, de-duplicated by id, in write order, capped. */
function mergeJournal(incidentId: string, inline: JournalEntry[] | undefined, keyed: Item[]): JournalEntry[] {
  const byId = new Map<string, Item>();
  (inline ?? []).forEach((e, i) => byId.set(e.id, { e: { ...e, text: cut(e.text) }, w: inlineOrder(i) }));
  for (const it of keyed) byId.set(it.e.id, it);
  return keepNewest(incidentId, [...byId.values()]).map((it) => it.e);
}

/** A claim made by addClaim: 15-digit epoch milliseconds, a dash, a nonce. Claims compare as strings. */
const isClaim = (c: string | undefined): c is string => !!c && /^\d{15}-/.test(c);

export class AccStore {
  constructor(
    readonly kv: KV,
    readonly opts: StoreOptions = {},
  ) {}

  private pause(): Promise<void> {
    const ms = this.opts.retryDelayMs ?? 300;
    return ms > 0 ? new Promise((r) => setTimeout(r, ms)) : Promise.resolve();
  }

  async getConfig(): Promise<AccConfig> {
    return normalizeConfig(parse<Partial<AccConfig>>(await this.kv.get("config")));
  }
  async saveConfig(c: AccConfig): Promise<void> {
    await this.kv.set("config", JSON.stringify({ ...c, updatedAt: new Date().toISOString() }));
  }

  /** Rows under prefix, re-checked case-sensitively (the App State filter is not). */
  private async rows(prefix: string): Promise<{ key: string; value: string }[]> {
    return (await this.kv.list(prefix)).filter((r) => r.key.startsWith(prefix));
  }

  // ── Incidents and their journal ───────────────────────────────────────────────────────────────

  private static item(value: string): Item | undefined {
    const raw = parse<JournalEntry & { _w?: string }>(value);
    if (!raw?.id) return undefined;
    const { _w, ...e } = raw;
    return { e, w: _w ?? `#${e.at}` };
  }
  private async journalRows(incidentId: string): Promise<(Item & { key: string })[]> {
    const out: (Item & { key: string })[] = [];
    for (const r of await this.rows(journalPrefix(incidentId))) {
      const it = AccStore.item(r.value);
      if (it) out.push({ ...it, key: r.key });
    }
    return out;
  }
  private hydrate(stored: StoredIncident, keyed: Item[]): Incident {
    const inc: StoredIncident = { ...stored };
    delete inc._rev;
    delete inc._revs;
    return { ...inc, journal: mergeJournal(inc.id, inc.journal, keyed) };
  }

  async listIncidents(): Promise<Incident[]> {
    const [rows, jrows] = await Promise.all([this.rows("incident:"), this.rows("journal:")]);
    const journals = new Map<string, Item[]>();
    for (const r of jrows) {
      const incidentId = r.key.slice("journal:".length, r.key.indexOf(":", "journal:".length));
      const it = AccStore.item(r.value);
      if (!incidentId || !it) continue;
      journals.set(incidentId, [...(journals.get(incidentId) ?? []), it]);
    }
    return rows
      .map((r) => parse<StoredIncident>(r.value))
      .filter((i): i is StoredIncident => !!i?.id)
      .map((i) => this.hydrate(i, journals.get(i.id) ?? []))
      .sort((a, b) => b.declaredAt.localeCompare(a.declaredAt));
  }
  async getIncident(id: string): Promise<Incident | undefined> {
    const stored = parse<StoredIncident>(await this.kv.get(`incident:${id}`));
    if (!stored) return undefined;
    return this.hydrate(stored, await this.journalRows(id));
  }
  async findIncidentByProblem(problemId: string): Promise<Incident | undefined> {
    return (await this.listIncidents()).find((i) => i.problemId === problemId);
  }

  /** Writes the entries that have no key yet, in order. An entry is immutable once written. */
  private async writeEntries(incidentId: string, entries: JournalEntry[], existing: Set<string>, legacy = new Map<string, number>()): Promise<void> {
    for (const e of entries) {
      if (existing.has(e.id)) continue;
      // Migrated inline entries keep their place ahead of every entry written as a key.
      const w = legacy.has(e.id) ? inlineOrder(legacy.get(e.id) ?? 0) : writeOrder();
      await this.kv.set(journalKey(incidentId, e.id), JSON.stringify({ ...e, text: cut(e.text), _w: w }));
      existing.add(e.id);
    }
  }
  /** Positions of the inline (pre-0.3.6) journal still held in a stored body. */
  private async inlineIds(id: string, stored?: StoredIncident): Promise<Map<string, number>> {
    const body = stored ?? parse<StoredIncident>(await this.kv.get(`incident:${id}`));
    return new Map((body?.journal ?? []).map((e, i) => [e.id, i]));
  }
  /** Deletes journal keys beyond the cap. Idempotent and safe to run concurrently (see keepNewest). */
  private async pruneJournal(incidentId: string): Promise<void> {
    const rows = await this.journalRows(incidentId);
    const keep = new Set(keepNewest(incidentId, rows).map((it) => it.e.id));
    for (const r of rows) if (!keep.has(r.e.id)) await this.kv.del(r.key);
  }
  /** Writes the incident body (journal excluded) within its share of the budget, with its revision lineage. */
  private async writeBody(i: Incident, revs: string[]): Promise<void> {
    let hypotheses = i.hypotheses.slice(-HYPOTHESES_CAP).map((h) => ({ ...h, text: cut(h.text) }));
    const body = () => JSON.stringify({ ...i, journal: [], hypotheses, _rev: revs.at(-1), _revs: revs });
    while (body().length > BODY_BYTES && hypotheses.length > 3) hypotheses = hypotheses.slice(1);
    await this.kv.set(`incident:${i.id}`, body());
  }

  /**
   * Writes a whole incident: the body is replaced, journal entries are added (never removed), then pruned.
   * To change an existing incident use updateIncident: this overwrites fields other runs may have changed.
   */
  async saveIncident(i: Incident): Promise<void> {
    const existing = new Set((await this.journalRows(i.id)).map((r) => r.e.id));
    // Entries first, so a legacy inline journal is never dropped by the body written below.
    await this.writeEntries(i.id, i.journal, existing, await this.inlineIds(i.id));
    await this.writeBody(i, [nonce()]);
    await this.pruneJournal(i.id);
  }

  /**
   * Appends to the journal without reading or touching the incident body, so concurrent appends never overwrite
   * each other and a stale read cannot drop an audit entry. Returns the incident as now read (may lag behind).
   */
  async appendJournal(incidentId: string, entries: JournalEntry[]): Promise<Incident | undefined> {
    await this.writeEntries(incidentId, entries, new Set());
    await this.pruneJournal(incidentId);
    return this.getIncident(incidentId);
  }

  /**
   * Patch-style update. Re-reads the incident right before writing, applies only fn's change, writes it with a new
   * revision and reads it back. A read-back that still shows the version this update started from is a stale read:
   * it is retried, then trusted. A read-back showing another writer's version that did not build on this revision
   * means the change was overwritten: fn runs again on the fresh incident. Journal entries fn adds are written once,
   * from the attempt that sticks. Without compare-and-set this narrows the window for a lost update; it cannot close it.
   * fn may mutate its argument or return a new incident. Returns the updated incident, or undefined if there is none.
   */
  async updateIncident(id: string, fn: (inc: Incident) => Incident | void): Promise<Incident | undefined> {
    for (let attempt = 1; ; attempt++) {
      const stored = parse<StoredIncident>(await this.kv.get(`incident:${id}`));
      if (!stored) return undefined;
      const rows = await this.journalRows(id);
      const keyed = new Set(rows.map((r) => r.e.id));
      const current = this.hydrate(stored, rows);
      const before = new Set(current.journal.map((e) => e.id));
      const draft = structuredClone(current);
      const returned = fn(draft);
      const next: Incident = returned ? returned : draft;
      const added = next.journal.filter((e) => !before.has(e.id));
      const strip = (x: Incident) => JSON.stringify({ ...x, journal: [] });
      if (strip(next) !== strip(current)) {
        // A legacy inline journal becomes keys before the body that drops it is written.
        await this.writeEntries(id, stored.journal ?? [], keyed, await this.inlineIds(id, stored));
        const rev = nonce();
        await this.writeBody(next, [...(stored._revs ?? []), rev].slice(-8));
        if ((await this.readBack(id, rev, stored)) === "overwritten" && attempt < UPDATE_ATTEMPTS) continue;
      }
      await this.writeEntries(id, added, keyed);
      await this.pruneJournal(id);
      return { ...next, journal: mergeJournal(id, next.journal, []) };
    }
  }
  private async readBack(id: string, rev: string, base: StoredIncident): Promise<"ok" | "overwritten"> {
    for (let i = 0; i < READ_BACK_TRIES; i++) {
      const back = parse<StoredIncident>(await this.kv.get(`incident:${id}`));
      if (back?._revs?.includes(rev)) return "ok";
      const stale = !back || back._rev === base._rev || (!!back._rev && !!base._revs?.includes(back._rev));
      if (!stale) return "overwritten";
      await this.pause();
    }
    return "ok"; // still the old version after several reads: a lagging read, not a conflict
  }

  // ── Approvals ─────────────────────────────────────────────────────────────────────────────────

  async listApprovals(): Promise<Approval[]> {
    const rows = await this.rows("approval:");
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

  /**
   * Records an attempt to decide an approval under its own key (create-only, so no attempt overwrites another).
   * Returns the claim; isFirstClaim tells whether it is the earliest live one.
   */
  async addClaim(approvalId: string, now = new Date()): Promise<string> {
    const claim = `${String(now.getTime()).padStart(15, "0")}-${nonce()}`;
    await this.kv.set(`claim:${approvalId}:${claim.slice(16)}`, claim);
    return claim;
  }
  /** True when no live claim earlier than this one is visible. The own claim counts even if the list lags. */
  async isFirstClaim(approvalId: string, claim: string, now = new Date()): Promise<boolean> {
    const since = now.getTime() - CLAIM_TTL_MS;
    const live = (await this.rows(`claim:${approvalId}:`)).map((r) => r.value).filter((c) => isClaim(c) && Number(c.slice(0, 15)) >= since);
    return [...live, claim].sort()[0] === claim;
  }
  /**
   * Reads the approval back after writing a decision with claim. "ours" when it shows the claim, or when it keeps
   * showing the version read before the write (no claim, or priorClaim: a lagging read, retried first); otherwise
   * the other decision that is stored now.
   */
  async readBackApproval(id: string, claim: string, priorClaim?: string): Promise<"ours" | Approval> {
    for (let i = 0; i < READ_BACK_TRIES; i++) {
      const back = await this.getApproval(id);
      if (back?.claim === claim) return "ours";
      if (back && back.claim && back.claim !== priorClaim && back.status !== "pending") return back; // a new, different claim
      await this.pause();
    }
    return "ours";
  }

  // ── Post-mortems, snapshots, heartbeats ───────────────────────────────────────────────────────

  async listPostmortems(): Promise<Postmortem[]> {
    const rows = await this.rows("postmortem:");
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

  /** One key per agent (heartbeat:<id>); the single legacy "heartbeats" key is still read, and loses to them. */
  async getHeartbeats(): Promise<AgentHeartbeats> {
    const all: AgentHeartbeats = { ...(parse<AgentHeartbeats>(await this.kv.get("heartbeats")) ?? {}) };
    for (const r of await this.rows("heartbeat:")) {
      const hb = parse<AgentHeartbeat>(r.value);
      if (hb?.id) all[hb.id] = hb;
    }
    return all;
  }
  async beat(id: AgentId, hb: Omit<AgentHeartbeat, "id">): Promise<void> {
    const prev = parse<AgentHeartbeat>(await this.kv.get(`heartbeat:${id}`)) ?? parse<AgentHeartbeats>(await this.kv.get("heartbeats"))?.[id];
    const today = (hb.lastRunAt ?? "").slice(0, 10);
    const sameDay = prev?.lastRunAt?.slice(0, 10) === today;
    await this.kv.set(`heartbeat:${id}`, JSON.stringify({ id, ...hb, runs24h: (sameDay ? prev?.runs24h ?? 0 : 0) + 1 }));
  }

  /** Removes every record flagged demo (incidents with their journal, approvals with their claims, post-mortems) and the demo snapshots. */
  async clearDemo(): Promise<number> {
    let n = 0;
    for (const [prefix, children] of [
      ["incident:", "journal:"],
      ["approval:", "claim:"],
      ["postmortem:", ""],
    ] as const) {
      for (const r of await this.rows(prefix)) {
        const v = parse<{ id?: string; demo?: boolean }>(r.value);
        if (!v?.demo) continue;
        await this.kv.del(r.key);
        if (children && v.id) for (const c of await this.rows(`${children}${v.id}:`)) await this.kv.del(c.key);
        n++;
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
