/**
 * App function "scenario": loads or clears the demonstration scenario in App State.
 *   { op: "load" } → { ok, records }     { op: "clear" } → { ok, removed }
 *   { op: "export" } → { ok, data }   every ACC record, for an offline review of the tenant's state
 * Only records flagged demo are ever removed.
 */
import { AccStore } from "../ui/app/core/store";
import { AppStateKV } from "../ui/app/core/appStateKV";
import { seedScenario } from "../ui/app/core/scenario";

export default async (payload: { op: "load" | "clear" | "export" }) => {
  const store = new AccStore(new AppStateKV());
  try {
    if (payload?.op === "load") return { ok: true, records: await seedScenario(store) };
    if (payload?.op === "clear") return { ok: true, removed: await store.clearDemo() };
    if (payload?.op === "export") {
      const kv = new AppStateKV();
      const rows = [];
      for (const prefix of ["config", "incident:", "journal:", "approval:", "claim:", "postmortem:", "snapshot:", "heartbeat"]) rows.push(...(await kv.list(prefix)));
      return { ok: true, data: rows };
    }
    return { ok: false, error: "Unknown op" };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : String(e) };
  }
};
