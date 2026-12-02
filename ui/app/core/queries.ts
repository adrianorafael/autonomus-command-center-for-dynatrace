/**
 * Every DQL query ACC runs, as constants (never concatenated with user input).
 * Each one was executed against the trial tenant on 2026-12-02; results and scanned bytes are in
 * specs/acc-core.md § Evidence.
 */

/** Q1 Mission Control: active, non-duplicate problems with the fields the UI shows (last 2 h). */
export const Q_ACTIVE_PROBLEMS = `fetch dt.davis.problems, from: now()-2h
| filter not(dt.davis.is_duplicate)
| dedup event.id, sort: {timestamp desc}
| filter event.status == "ACTIVE"
| fields event.id, display_id, event.name, event.category, event.start, dt.davis.affected_users_count, root_cause_entity_name
| sort event.start desc
| limit 200`;

/** Q2 Mission Control: problems opened per 10 minutes over the last 6 h, by category. */
export const Q_PROBLEM_TREND = `fetch dt.davis.problems, from: now()-6h
| filter not(dt.davis.is_duplicate)
| dedup event.id, sort: {timestamp asc}
| makeTimeseries opened = count(), by: {event.category}, interval: 10m, time: event.start`;

/** Q3 Coverage Agent: smartscape node counts by type. */
export const Q_NODE_COUNTS = `smartscapeNodes "*"
| summarize n = count(), by: {type}`;

/** Q4 Coverage Agent: distinct business event providers in the last 24 h. */
export const Q_BIZEVENT_PROVIDERS = `fetch bizevents, from: now()-24h
| summarize providers = countDistinct(event.provider)`;

/** Q5 Governance Agent: current status of the problems behind open ACC incidents (ids validated, see problemStatusQuery). */
export function problemStatusQuery(ids: string[]): string | undefined {
  const safe = ids.filter((id) => /^[A-Za-z0-9_-]{1,64}$/.test(id)).slice(0, 50);
  if (!safe.length) return undefined;
  return `fetch dt.davis.problems, from: now()-7d
| filter in(event.id, array(${safe.map((id) => `"${id}"`).join(", ")}))
| dedup event.id, sort: {timestamp desc}
| fields event.id, event.status, event.end`;
}

/**
 * Q6 · Mission Control lens cards: Dynatrace problems of the last 24 h per lens (NOC/SOC/BOC), total and still open.
 * The lens rule mirrors commander.lensOf. Validated on the trial tenant 2026-12-02: ~20 MB scanned, rows
 * { lens: "NOC" | "SOC" | "BOC", total: "1164", open: "23" } (longs as strings). Refreshed every 5 minutes.
 */
export const Q_LENS_24H = `fetch dt.davis.problems, from: now()-24h
| filter dt.davis.is_duplicate == false
| summarize {status = takeLast(event.status), category = takeLast(event.category), name = takeLast(event.name)}, by:{event.id}
| fieldsAdd t = lower(concat(name, " ", category))
| fieldsAdd lens = if(contains(t, "attack") or contains(t, "vulnerab") or contains(t, "threat") or contains(t, "intrusion") or contains(t, "security") or contains(t, "malware") or contains(t, "exploit"), "SOC",
    else: if(contains(t, "order") or contains(t, "checkout") or contains(t, "payment") or contains(t, "revenue") or contains(t, "conversion") or contains(t, "cart") or contains(t, "bizevent"), "BOC", else: "NOC"))
| summarize {total = count(), open = countIf(status != "CLOSED")}, by:{lens}`;
