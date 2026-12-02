/**
 * Reads the agent workflows ("ACC ·" title prefix) and their executions over a time range.
 *
 * Exact totals come from `PaginatedExecutionList.count` (one `limit: 1` call per workflow and state);
 * runtimes and the bars come from a capped sample of execution rows, and the UI says when it is capped.
 * Only fields typed in @dynatrace-sdk/client-automation are read. Offline (no platform runtime) nothing
 * is fetched and every figure stays unknown.
 */
import { useEffect, useState } from "react";
import { executionsClient, workflowsClient } from "@dynatrace-sdk/client-automation";
import { aggregate, RANGES, type ExecLite, type RangeId, type SampleStats } from "./executionStats";

export interface WfInfo {
  id: string;
  title: string;
  isDeployed?: boolean;
  lastState?: ExecLite["state"];
  lastAt?: string;
}

export interface WfRun {
  total?: number;
  success?: number;
  errors?: number;
  sample: SampleStats;
  /** True when fewer rows were read than executions exist in the range. */
  capped: boolean;
}

const PAGE = 100;
const MAX_PAGES = 3; // rows per workflow ≤ 300

const msg = (e: unknown) => (e instanceof Error ? e.message : String(e));

export function useAgentWorkflows(offline: boolean) {
  const [wfs, setWfs] = useState<WfInfo[] | undefined>(offline ? [] : undefined);
  const [error, setError] = useState<string>();
  useEffect(() => {
    if (offline) return;
    workflowsClient
      .getWorkflows({ search: "ACC ·", limit: 50 })
      .then((r) =>
        setWfs(
          r.results.map((w) => ({
            id: w.id,
            title: w.title,
            isDeployed: w.isDeployed,
            lastState: w.lastExecution?.state,
            lastAt: w.lastExecution?.startedAt ? new Date(w.lastExecution.startedAt).toISOString() : undefined,
          })),
        ),
      )
      .catch((e: unknown) => setError(msg(e)));
  }, [offline]);
  return { wfs, error };
}

export function useExecutions(wfs: WfInfo[] | undefined, range: RangeId) {
  const [runs, setRuns] = useState<Record<string, WfRun>>({});
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string>();
  const ids = (wfs ?? []).map((w) => w.id).join(",");
  useEffect(() => {
    if (!ids) {
      setRuns({});
      return;
    }
    setRuns({}); // never show the previous range's figures under the new label
    const ctrl = new AbortController();
    const now = Date.now();
    const startedAtGte = new Date(now - RANGES[range].ms).toISOString();
    const count = (workflow: string, state?: string[]) =>
      executionsClient.getExecutions({ workflow: [workflow], startedAtGte, state, limit: 1, abortSignal: ctrl.signal }).then((r) => r.count);
    const rows = async (workflow: string): Promise<ExecLite[]> => {
      const out: ExecLite[] = [];
      for (let page = 0; page < MAX_PAGES; page++) {
        const r = await executionsClient.getExecutions({ workflow: [workflow], startedAtGte, limit: PAGE, offset: page * PAGE, abortSignal: ctrl.signal });
        out.push(...r.results.map((e) => ({ workflow: e.workflow, state: e.state, startedAt: e.startedAt, runtime: e.runtime, stateInfo: e.stateInfo })));
        if (r.results.length < PAGE || out.length >= r.count) break;
      }
      return out;
    };
    setLoading(true);
    setError(undefined);
    Promise.all(
      ids.split(",").map(async (id) => {
        const [total, success, errors, sample] = await Promise.all([count(id), count(id, ["SUCCESS"]), count(id, ["ERROR"]), rows(id)]);
        const run: WfRun = { total, success, errors, sample: aggregate(sample, range, now), capped: sample.length < total };
        return [id, run] as const;
      }),
    )
      .then((pairs) => {
        if (!ctrl.signal.aborted) setRuns(Object.fromEntries(pairs));
      })
      .catch((e: unknown) => {
        if (!ctrl.signal.aborted) setError(msg(e));
      })
      .finally(() => {
        if (!ctrl.signal.aborted) setLoading(false);
      });
    return () => ctrl.abort();
  }, [ids, range]);
  return { runs, loading, error };
}
