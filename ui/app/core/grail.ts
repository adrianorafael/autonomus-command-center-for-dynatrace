/**
 * Minimal Grail query runner for app functions and workflow actions
 * (@dynatrace-sdk/client-query: queryExecute + queryPoll). The UI uses useDql instead.
 * Scopes: storage:buckets:read plus the table scope of the query.
 */
import { queryExecutionClient } from "@dynatrace-sdk/client-query";

export type GrailRecord = Record<string, unknown>;

export async function runQuery(query: string, opts: { timeoutMs?: number; maxResultRecords?: number } = {}): Promise<GrailRecord[]> {
  const deadline = Date.now() + (opts.timeoutMs ?? 30_000);
  let r = await queryExecutionClient.queryExecute({
    body: { query, requestTimeoutMilliseconds: 10_000, maxResultRecords: opts.maxResultRecords ?? 1000, defaultScanLimitGbytes: 1 },
  });
  while (r.state !== "SUCCEEDED") {
    if (r.state === "FAILED" || r.state === "CANCELLED" || r.state === "RESULT_GONE" || !r.requestToken) {
      throw new Error(`Grail query ${r.state}`);
    }
    if (Date.now() > deadline) throw new Error("Grail query timed out");
    r = await queryExecutionClient.queryPoll({ requestToken: r.requestToken, requestTimeoutMilliseconds: 5_000 });
  }
  return (r.result?.records ?? []).filter((x) => !!x && typeof x === "object") as GrailRecord[];
}
