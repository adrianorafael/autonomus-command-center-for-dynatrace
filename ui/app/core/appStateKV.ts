/**
 * KV port over the App State service (@dynatrace-sdk/client-state). Works in the UI, in app
 * functions and in custom workflow actions, because all three run as this app.
 * Scopes: state:app-states:read / write / delete.
 */
import { stateClient } from "@dynatrace-sdk/client-state";
import type { KV } from "./store";

const isNotFound = (e: unknown) => {
  const s = String((e as { message?: string })?.message ?? e);
  return s.includes("404") || /not found|unknown key/i.test(s);
};

export class AppStateKV implements KV {
  async get(key: string): Promise<string | undefined> {
    try {
      const r = await stateClient.getAppState({ key });
      return r.value;
    } catch (e) {
      if (isNotFound(e)) return undefined;
      throw e;
    }
  }
  async set(key: string, value: string): Promise<void> {
    await stateClient.setAppState({ key, body: { value } });
  }
  async list(prefix: string): Promise<{ key: string; value: string }[]> {
    const safe = prefix.replace(/'/g, "\\'");
    const rows = await stateClient.getAppStates({ filter: `key starts-with '${safe}'`, addFields: "value" });
    return rows.map((r) => ({ key: r.key, value: (r as { value?: string }).value ?? "" }));
  }
  async del(key: string): Promise<void> {
    try {
      await stateClient.deleteAppState({ key });
    } catch (e) {
      if (!isNotFound(e)) throw e;
    }
  }
}
