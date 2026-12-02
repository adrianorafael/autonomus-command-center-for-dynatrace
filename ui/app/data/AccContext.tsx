/**
 * App-wide ACC data: incidents, approvals, post-mortems, snapshots, policy and agent heartbeats.
 *
 * Inside Dynatrace the store is App State and side effects go through the "gateway" and
 * "scenario" app functions. Offline (no platform runtime: local preview, screenshots) the store
 * is in memory and seeded with the demonstration scenario, so every screen can be reviewed.
 * App State reads cost no DPS; they refresh every 15 s while the tab is visible.
 */
import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { getEnvironmentId } from "@dynatrace-sdk/app-environment";
import { functions } from "@dynatrace-sdk/app-utils";
import { AccStore, MemoryKV } from "../core/store";
import { AppStateKV } from "../core/appStateKV";
import { decideApproval, requestAction } from "../core/gateway";
import { seedScenario } from "../core/scenario";
import { normalizeConfig } from "../core/policy";
import type { AccConfig, ActionRequest, AgentHeartbeats, Approval, CoverageSnapshot, GatewayOutcome, Incident, Postmortem, SloSnapshot } from "../core/model";

export function isOffline(): boolean {
  try {
    const id = getEnvironmentId();
    return !id || id.startsWith("dt.missing");
  } catch {
    return true;
  }
}

export interface AccData {
  offline: boolean;
  loading: boolean;
  error?: string;
  lastLoadedAt?: Date;
  incidents: Incident[];
  approvals: Approval[];
  postmortems: Postmortem[];
  slo?: SloSnapshot;
  coverage?: CoverageSnapshot;
  config: AccConfig;
  heartbeats: AgentHeartbeats;
  refresh: () => Promise<void>;
  request: (req: ActionRequest) => Promise<GatewayOutcome>;
  decide: (approvalId: string, decision: "approved" | "rejected", decidedBy: string, comment?: string) => Promise<Approval>;
  saveConfig: (c: AccConfig) => Promise<void>;
  loadDemo: () => Promise<number>;
  clearDemo: () => Promise<number>;
}

const Ctx = createContext<AccData | undefined>(undefined);

async function callFn<T>(name: string, data: unknown): Promise<T> {
  const res = await functions.call(name, { data });
  const body = (await res.json()) as { ok: boolean; error?: string; data?: T } & Record<string, unknown>;
  if (!body.ok) throw new Error(body.error ?? `${name} failed`);
  return (body.data ?? body) as T;
}

export const AccProvider = ({ children }: { children: React.ReactNode }) => {
  const offline = useMemo(isOffline, []);
  const store = useMemo(() => new AccStore(offline ? new MemoryKV() : new AppStateKV()), [offline]);
  const seeded = useRef(false);
  const [state, setState] = useState<Omit<AccData, "refresh" | "request" | "decide" | "saveConfig" | "loadDemo" | "clearDemo" | "offline">>({
    loading: true,
    incidents: [],
    approvals: [],
    postmortems: [],
    config: normalizeConfig(undefined),
    heartbeats: {},
  });

  const refresh = useCallback(async () => {
    try {
      if (offline && !seeded.current) {
        seeded.current = true;
        // Offline review of a tenant export (scenario function, op "export") placed next to the built UI as
        // snapshot.json — local only, never committed. Without it, the demonstration scenario is used.
        const snap = new URLSearchParams(window.location.search).get("snapshot");
        if (snap === "1") {
          const res = await fetch("/ui/snapshot.json");
          const rows = (await res.json()) as { key: string; value: string }[];
          for (const r of rows) await store.kv.set(r.key, r.value);
          seeded.current = true;
        } else {
        await seedScenario(store);
        const now = new Date().toISOString();
        await store.beat("incident-commander", { lastRunAt: now, lastOutcome: "success", lastMessage: "Demo: opened 3 incidents" });
        await store.beat("slo-agent", { lastRunAt: now, lastOutcome: "success", lastMessage: "Demo: 6 SLOs evaluated, 1 freeze proposed" });
        await store.beat("governance-agent", { lastRunAt: now, lastOutcome: "success", lastMessage: "Demo: 3 ITSM incidents in sync" });
        await store.beat("coverage-agent", { lastRunAt: now, lastOutcome: "success", lastMessage: "Demo: coverage 71%" });
        await store.beat("postmortem-agent", { lastRunAt: now, lastOutcome: "success", lastMessage: "Demo: 1 draft in review" });
        }
      }
      const [incidents, approvals, postmortems, slo, coverage, config, heartbeats] = await Promise.all([
        store.listIncidents(),
        store.listApprovals(),
        store.listPostmortems(),
        store.getSloSnapshot(),
        store.getCoverageSnapshot(),
        store.getConfig(),
        store.getHeartbeats(),
      ]);
      setState({ loading: false, incidents, approvals, postmortems, slo, coverage, config, heartbeats, lastLoadedAt: new Date() });
    } catch (e) {
      setState((s) => ({ ...s, loading: false, error: e instanceof Error ? e.message : String(e) }));
    }
  }, [offline, store]);

  useEffect(() => {
    void refresh();
    const t = window.setInterval(() => {
      if (document.visibilityState === "visible") void refresh();
    }, 15_000);
    return () => window.clearInterval(t);
  }, [refresh]);

  const request = useCallback(
    async (req: ActionRequest) => {
      const out = offline ? await requestAction(store, req) : await callFn<GatewayOutcome>("gateway", { op: "request", request: req });
      await refresh();
      return out;
    },
    [offline, store, refresh],
  );

  const decide = useCallback(
    async (approvalId: string, decision: "approved" | "rejected", decidedBy: string, comment?: string) => {
      const out = offline
        ? await decideApproval(store, approvalId, decision, decidedBy, comment)
        : await callFn<Approval>("gateway", { op: "decide", approvalId, decision, decidedBy, comment });
      await refresh();
      return out;
    },
    [offline, store, refresh],
  );

  const saveConfig = useCallback(
    async (c: AccConfig) => {
      await store.saveConfig(c);
      await refresh();
    },
    [store, refresh],
  );

  const loadDemo = useCallback(async () => {
    const n = offline ? await seedScenario(store) : (await callFn<{ records: number }>("scenario", { op: "load" })).records;
    await refresh();
    return n;
  }, [offline, store, refresh]);

  const clearDemo = useCallback(async () => {
    const n = offline ? await store.clearDemo() : (await callFn<{ removed: number }>("scenario", { op: "clear" })).removed;
    await refresh();
    return n;
  }, [offline, store, refresh]);

  const value: AccData = { ...state, offline, refresh, request, decide, saveConfig, loadDemo, clearDemo };
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
};

export function useAcc(): AccData {
  const v = useContext(Ctx);
  if (!v) throw new Error("useAcc outside AccProvider");
  return v;
}
