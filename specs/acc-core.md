# Spec — Autonomous Command Center for Dynatrace (core, v0.x)

> Status: **approved** by the repository owner on 2026-12-02 ("continue the next development steps"), after the
> Phase 1 blueprint (architecture, agent map with RACI, BPMN per agent, end-to-end flow, navigation map, hi-fi
> mockups). This spec turns that blueprint into what v0.x builds. Anything the blueprint lists that is not here is
> deliberately left for a later increment (see *Non-goals*).

## Goal

An autonomous NOC inside Dynatrace. Agents run incidents; people configure, approve high-impact actions and join
the human war room. *"Day to day, the human watches; the human does not operate."*

- **Agent** = a Dynatrace workflow with at least one Dynatrace Intelligence step.
- **Autonomy** is explicit per action type × environment: **L0** observe, **L1** recommend, **L2** execute after
  approval, **L3** execute and inform.
- **One exit**: every side effect passes the **Action Gateway**, which decides by policy and writes the journal
  *before* anything runs.
- The **SRE Agent** is Dynatrace's own `dt-system-incident-agent`, called with `run-agent`. ACC orchestrates it and
  never re-implements it.
- ACC is **not an ITSM**. Official incident, problem and change records live in the customer's ServiceNow or Jira;
  ACC stores references and sync health.

## Non-goals (v0.x)

- Real executors. The gateway's executor is **simulated**: policy, approvals, journal and audit are real, the final
  effect on the target system is not. Real executors (DevCycle flag off, pipeline rollback, Kubernetes) come in
  increment 4 behind the same gateway.
- Real ITSM writes. The Governance Agent produces placeholder numbers (`SIM-INC-…`) until a connection exists.
- Slack/Teams approval adapters, human war room transcription, external agents over MCP/A2A, Bluebox. All remain
  premises (P5–P9) from the blueprint.

## Architecture

```
Davis problem ──► ACC · Incident Commander Agent (workflow)
                    open_incident ─► [record]  App State: incident:<id>
                    call_sre_agent ─► run-agent dt-system-incident-agent   (major incidents only)
                    record_finding ─► [record]  hypothesis + recommendations
                    choose_action  ─► prompt-generative-ai (one action id from the catalog)
                    request_action ─► [request-action]  Action Gateway ─► L1 record | L2 approval | L3 execute
                    status_summary ─► prompt-generative-ai ─► [record] journal

Schedules ──► ACC · SLO Agent (30 min) · Governance Agent (5 min) · Post-mortem Agent (60 min) · Coverage Agent (daily)
              each: [evaluate] step ─► prompt-generative-ai ─► [record]

UI (Strato) ── reads App State · useDql for live problems · SLO API via the agent · workflows list
            ── writes through app functions: gateway (request / decide / expire), scenario (load / clear / export)
```

`[record]`, `[request-action]`, `[evaluate]` are the app's custom workflow actions
(`my.autonomous.command.center:record | request-action | evaluate`).

## Data

### Storage (App State, scopes `state:app-states:*`)

| Key | Content | Writer |
| --- | --- | --- |
| `config` | Autonomy policy, pause, major-incident criteria, ITSM, approval channel, timeouts | Settings screen |
| `incident:<id>` | Incident without its journal: hypotheses, agents, ITSM refs, impact (older records may still hold an inline journal, merged on read) | `record` action, gateway |
| `journal:<incidentId>:<entryId>` | One journal entry. Written once, never read-modify-written; the newest 150 (and at most 32 KB) per incident are kept | `record` action, gateway, agents |
| `approval:<id>` | L2 request, risk, approver role, deadline, decision, execution result | gateway |
| `claim:<approvalId>:<nonce>` | One decision attempt on an approval (create-only); the earliest claim wins | gateway |
| `postmortem:<id>` | Blameless draft: timeline, cause, factors, actions, suggested bizevents | Post-mortem Agent |
| `snapshot:slo` | Last SLO evaluation (+ Dynatrace Intelligence explanation) | SLO Agent |
| `snapshot:coverage` | Last coverage scan (+ summary) | Coverage Agent |
| `heartbeat:<agentId>` | Last run of one agent (the legacy `heartbeats` key is still read) | every agent |

App State is limited to 400 KB per app: journals are capped and demo records can be removed in Settings.

**Concurrency.** The App State API (`@dynatrace-sdk/client-state`) has no version, ETag, conditional write or lock:
`setAppState` is an unconditional PUT. ACC therefore avoids read-modify-write where it can: a journal entry is its own
key, so concurrent appends never overwrite each other, and each agent has its own heartbeat key. Changes to an
incident's other fields go through `updateIncident(id, fn)`: re-read, apply only the caller's change, write with a
revision token, read back and re-apply if another writer replaced it without building on it. A read right after a
write can return the previous value (observed on a tenant), so a read-back that still shows the old version is retried
(about 300 ms apart) and then trusted; only a different writer's version counts as a conflict. That narrows the window
for a lost field update to a few requests; it cannot close it without a compare-and-set.

Approval decisions: each attempt writes a `claim:` key; the earliest claim of the last 2 minutes wins, re-reads the
approval (a decision that finished meanwhile wins), writes the decision and reads it back as above. An attempt that
loses after writing puts the approval back to pending. An "approved" record without an execution older than
2 minutes can be decided again. Resolving or closing an incident withdraws its pending approvals (status `expired`,
journal note, nothing executed).

### DQL (every query executed on the trial tenant, 2026-12-02)

Q1 — active problems (Mission Control):

```
fetch dt.davis.problems, from: now()-2h
| filter not(dt.davis.is_duplicate)
| dedup event.id, sort: {timestamp desc}
| filter event.status == "ACTIVE"
| fields event.id, display_id, event.name, event.category, event.start, dt.davis.affected_users_count, root_cause_entity_name
| sort event.start desc
| limit 200
```

Q2 — problems opened per 10 minutes by category (Mission Control):

```
fetch dt.davis.problems, from: now()-6h
| filter not(dt.davis.is_duplicate)
| dedup event.id, sort: {timestamp asc}
| makeTimeseries opened = count(), by: {event.category}, interval: 10m, time: event.start
```

Q3 — monitored entities by type (Coverage Agent): `smartscapeNodes "*" | summarize n = count(), by: {type}`

Q4 — business event providers (Coverage Agent):
`fetch bizevents, from: now()-24h | summarize providers = countDistinct(event.provider)`

| Check | Q1 | Q2 | Q3 | Q4 |
| --- | --- | --- | --- | --- |
| Executed against the tenant | ✅ | ✅ | ✅ | ✅ |
| Records returned | 3 shown (24 active) | 5 series × 37 buckets | 4 types | 1 row (3) |
| Fields confirmed | ✅ | ✅ (`timeframe`, `interval`, `opened[]`) | ✅ (`type`, `n`) | ✅ (`providers`) |
| `scannedBytes` per run | 6.6 MB | 10.2 MB | 0 | 3.9 MB |

Q5 — status of the problems behind open ACC incidents (Governance Agent; ids validated against `^[A-Za-z0-9_-]{1,64}$`, max 50):

```
fetch dt.davis.problems, from: now()-7d
| filter in(event.id, array("P-…", …))
| dedup event.id, sort: {timestamp desc}
| fields event.id, event.status, event.end
```

Executed 2026-12-02: 2 records, `event.status` CLOSED with `event.end`, 3.1 MB scanned.

Q6 — problems of the last 24 h per lens (Mission Control lens cards, every 5 min while visible; replaces Q1 and Q2
on that screen since 0.4.0; the lens rule mirrors `commander.lensOf`):

```
fetch dt.davis.problems, from: now()-24h
| filter dt.davis.is_duplicate == false
| summarize {status = takeLast(event.status), category = takeLast(event.category), name = takeLast(event.name)}, by:{event.id}
| fieldsAdd t = lower(concat(name, " ", category))
| fieldsAdd lens = if(<security words>, "SOC", else: if(<business words>, "BOC", else: "NOC"))
| summarize {total = count(), open = countIf(status != "CLOSED")}, by:{lens}
```

Executed 2026-12-02: rows `{lens: "NOC", total: "1164", open: "23"}`, `{lens: "BOC", total: "435", open: "9"}` (longs as
strings; a lens with no problem returns no row), 20.4 MB scanned.

Coverage screen entities (once per visit): `smartscapeNodes "*" | filter in(type, array("SERVICE", "FRONTEND")) |
fields id, type, name, rum = dt.rum.instrumentation.rum.enabled, frontend.type | limit 30`. Executed 2026-12-02: 4 rows,
0 bytes scanned.

`dt.entity.*` and `fetch smartscape.nodes` were rejected by the tenant; `smartscapeNodes "*"` is the working form.

### SLOs

`serviceLevelObjectivesClient.getSlos` and `serviceLevelObjectivesEvaluationClient.startSloEvaluation / pollSloEvaluation`
(`@dynatrace-sdk/client-service-level-objectives` 1.1.1). Burn rate is computed by ACC: consumed error ÷ allowed error
over the SLO's own window. Budget left = (value − target) ÷ (100 − target).

## Scopes

| Scope | Justification |
| --- | --- |
| `storage:buckets:read` | Any Grail read |
| `storage:events:read` | `dt.davis.problems` (Q1, Q2) |
| `storage:bizevents:read` | Q4 |
| `storage:smartscape:read` | Q3 |
| `state:app-states:read` / `write` / `delete` | ACC records (above); delete only for demo records |
| `slo:slos:read` | SLO Agent |
| `automation:workflows:read` | Agent catalog: installed workflows and last runs |
| `automation:workflows:run` | Agent catalog: *Run now* |

`automation:workflows:write` is **not** requested (third-party apps cannot hold it); workflows are installed by
`scripts/install-agents.mjs` with an administrator token.

## Autonomy policy (defaults)

| Action | Production | Staging | Development | Approver |
| --- | --- | --- | --- | --- |
| Annotate problem, notify owner, open war room, ITSM incident create/update, ITSM problem | L3 | L3 | L3 | — |
| ITSM change | L2 | L3 | L3 | Change manager |
| Feature flag off | L2 | L3 | L3 | Application owner |
| Roll back deployment | L2 | L2 | L3 | Application owner |
| Restart / scale workload | L2 | L3 | L3 | Platform on-call |
| Freeze deployments | L2 | L2 | L3 | Application owner |
| Lift a freeze | L3 | L3 | L3 | — |
| Create business event rule | L1 | L2 | L3 | Observability lead |

Gateway rules: global pause → everything becomes L1; confidence below the minimum (default 80%), missing or malformed turns L3 into L2; the environment comes from the incident, not the caller; approving re-checks pause and policy;
an action id outside the catalog is recorded as L1; no target → blocked. Approvals expire (default 60 min) and
nothing runs on expiry.

## Incident rules

Severity: ≥ 1,000 affected users → P1; availability → P2; error → P2 with ≥ 100 users else P3; slowdown → P3/P4;
resource contention → P4; other → P5. Major = P1/P2 or ≥ 500 users (configurable). Lens: SOC for security wording,
BOC for order/checkout/payment wording, else NOC. The SRE Agent runs only for major incidents (AI Unit cost).

## UI

Nine screens plus help, Strato only (`layouts`, `typography`, `content`, `buttons`, `forms`, `tables`, `charts`,
`notifications`, `navigation`; icons from `@dynatrace/strato-icons`; colours from `@dynatrace/strato-design-tokens`).

| Screen | Question it answers | Main components |
| --- | --- | --- |
| Mission Control | Is anything on fire, and is someone on it? | KPI tiles, incident cards, activity feed, `TimeseriesChart` (bars), `DataTable` |
| Incident + agents' war room | What happens, what do agents believe, what do they need from me? | Agents list with `HealthIndicator`, journal, hypotheses with `ProgressBar`, approval cards |
| Approvals | What waits for my decision? | Approval cards, decision history `DataTable` |
| SLOs | Which promises are about to break? | `CategoricalBarChart` ranking, `MeterBarChart` per SLO, agent explanation (`Markdown`) |
| Governance | Is everything officially recorded? | KPIs, records `DataTable`, agent rules |
| Post-mortems | What did we learn? | List + document view |
| Coverage | Where are we blind? | `GaugeChart`, `CategoricalBarChart`, check cards |
| Agents | Which agents exist, are they healthy, who is accountable? | Agent cards, workflow state, RACI `DataTable` |
| Settings | How much may agents do alone? | Policy matrix with `Select`, `Switch`, `NumberInput` |
| Help | How does it work? | Generated from `docs/help/*.md`, BPMN diagrams |

Colour carries meaning and always comes with text: severity P1–P5; amber = a person decides (L2); violet = agent
output (Dynatrace Intelligence); green = executed/covered. Wall mode = full screen + rotation across overview screens.

## Data contract

| Component | Shape | Verified in |
| --- | --- | --- |
| `TimeseriesChart.Bar` | `Timeseries` from `convertQueryResultToTimeseries(TypedQueryResult)` | `charts/timeseries/utils/convert-to-timeseries/convert-to-timeseries.d.ts:12` |
| `CategoricalBarChart` | `{ category: string; value: number }[]` | Command Center usage + build |
| `MeterBarChart`, `GaugeChart` | `value: number`, `min`, `max`, `unit="percent"` | build |
| `DataTable` | typed rows + `DataTableColumnDef<T>[]` | `tables` exports, build |

## States

Every list has an empty state that says what fills it ("install the agent workflows, or load the demonstration
scenario"). Errors from DQL or workflows are shown in place. Offline (no runtime) the app runs an in-memory demo and
says so in a banner.

## Cost

| | |
| --- | --- |
| Recurring Grail queries | Q6 on Mission Control only, every 5 min while the tab is visible (~20.4 MB per refresh on the trial tenant); the SLO screen runs 12 SLO evaluations when an SLO is selected |
| App State reads | every 15 s while visible (no DPS) |
| Agents | Coverage Q3+Q4 daily (~3.9 MB); SLO API evaluation every 30 min; Governance Q5 every 5 min while real incidents are open (~3 MB) |
| AI | one `run-agent` per **major** incident; `prompt-generative-ai`: 2 per major incident, 1 per SLO run, 1 per post-mortem, 1 per coverage run, 1 per governance run that created records |

## Security

No credentials in the app or the repository. Connections (ITSM, chat) are created in Dynatrace. App functions
validate inputs (decision values, length caps). The approver's display name comes from the platform session, never
an e-mail. Journals hold roles, not personal names.

## Evidence

| Claim | Source | Verified |
| --- | --- | --- |
| `run-agent` inputs and `text` result; 20 tool-call ceiling | SRE Agent template installed on the tenant | ✅ |
| `prompt-generative-ai` inputs (`config`, `prompt`, `instruction`, `supplementary`, `autoTrim`) | Alert Reduction and Kubernetes templates on the tenant | ✅ |
| Davis problem trigger fields; `startsWith` not enabled in trigger filters, `matchesValue` works | Automation API responses, 2026-12-02 | ✅ |
| Schedule interval ≤ 720 min; cron trigger accepted | Automation API responses | ✅ |
| Workflows can be created/run/deleted with the session's platform credential | API probe, 2026-12-02 | ✅ |
| App function and action names must differ | `dt-app build` error | ✅ |
| `AppHeader.Menus` keeps one custom child | `layouts/app-header/Menus.js` | ✅ |
| SLO evaluation result fields (`status`, `value`, `errorBudget`) | `client-service-level-objectives` d.ts + live call | ✅ |
| SLO Agent and Coverage Agent run end to end with Dynatrace Intelligence | executions on the tenant, 2026-12-02 | ✅ |

## Docs impact

README, `docs/index.html` and `docs/help/*.md` describe the same features, scopes and costs; the in-app help is
generated from `docs/help`.
