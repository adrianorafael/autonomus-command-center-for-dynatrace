/**
 * App function "scenario": loads or clears the demonstration scenario in App State.
 *   { op: "load" } → { ok, records }     { op: "clear" } → { ok, removed }
 * Only records flagged demo are ever removed.
 */
import { AccStore } from "../ui/app/core/store";
import { AppStateKV } from "../ui/app/core/appStateKV";
import { seedScenario } from "../ui/app/core/scenario";

export default async (payload: { op: "load" | "clear" }) => {
  const store = new AccStore(new AppStateKV());
  try {
    if (payload?.op === "load") return { ok: true, records: await seedScenario(store) };
    if (payload?.op === "clear") return { ok: true, removed: await store.clearDemo() };
    return { ok: false, error: "Unknown op" };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : String(e) };
  }
};
