# Changelog

All notable changes to Autonomous Command Center for Dynatrace. Format: [Keep a Changelog](https://keepachangelog.com/);
versions follow `app.config.json` → `app.version` (pre-1.0: MINOR may break).

## [0.4.1] - 2026-12-02

### Added
- The in-app Help is available in English, Português (BR) and Español: a language selector, `?lang=` links, and the
  reader's choice remembered in the browser (never the browser language). UI names and diagrams stay in English.

### Fixed
- Table cells use `DataTable.DefaultCell`, so chips, dates and durations get the table's padding and vertical alignment.
- Spacing and alignment across every screen: card padding 16, inner boxes 12, nothing closer than 8 px to a border,
  meta text centred with its title, chips that carry meaning (levels, status, ITSM) never truncated, tabular numbers.
- All times use the 24 h clock, so "PM" no longer wraps onto its own line.
- Mission Control, Incident, Approvals, SLOs, Coverage, Governance, Post-mortem, Agents and Settings fit 1280 px
  without horizontal overflow (Settings' integrations rail moves below the policy matrix under 1600 px).

## [0.4.0] - 2026-12-02

### Changed
- Every screen follows the high-fidelity mockups of the blueprint (M1–M9), in English, with Strato components:
  - **Mission Control:** status strip with clock and freshness; NOC / SOC / BOC lens cards with a ring of problems
    resolved in 24 h; the incident in focus with its phase rail, the agents around the Incident Commander, the
    leading hypothesis and the next step with the approval countdown; other incidents; agents in action; error budget
    consumed; waiting for a person.
  - **Incident:** header with live timer, phase rail with times, impact, entities, people and ITSM on the left; the
    agents' war room journal with filters in the centre; hypotheses and actions (done, pending with Approve/Reject,
    planned) on the right.
  - **Approvals:** pending queue by urgency and decided history; a decision card with countdown, why, what will happen,
    blast radius and way back, and A/R/J/K keyboard shortcuts; incident context and audit trail.
  - **SLOs:** KPIs, budget-left chart with history from SLO evaluations and a linear projection, burn windows,
    ranking, freeze table.
  - **Governance:** ITSM sync strip, incident / change / problem lanes with linked records, repeat incidents, sync log.
  - **Post-mortem:** sticky table of contents and facts, timeline, cause and factors, lessons, corrective actions,
    business impact and suggested business events (requested through the Action Gateway).
  - **Coverage:** score ring, entity × capability matrix, recommendations, coverage per lens.
  - **Agents:** KPI strip and one card per agent with real workflow executions (success, mean time, sparkline), range
    toggle, RACI.
  - **Settings:** section navigation, level picker per action and environment with the L2 band, integrations rail;
    unsaved edits no longer reset on the 15-second refresh.
- Mission Control reads one query (Q6, 24 h of problems per lens) every 5 minutes instead of two every 2 minutes.

## [0.3.6] - 2026-12-02

### Fixed (concurrent writers and stale reads in App State)
- No journal entry is lost any more when workflow runs write the same incident at once: each entry is its own App
  State key (`journal:<incidentId>:<entryId>`), appended without reading the incident. Gateway audit entries
  ("Executing", "Done", approvals, expiries) use this path only. Reads merge the keys, newest 150 kept (and at most
  32 KB per incident); older keys are pruned on write.
- Changes to an incident's other fields (`add-finding`, `set-status`, mitigation effects, ITSM sync, resolution,
  post-mortem link) are patches: `updateIncident` re-reads, applies only that change, writes it with a revision and
  re-applies it if another writer replaced the incident without building on it. The governance sync no longer saves
  a stale copy over the gateway's journal.
- An approval no longer gets stuck as "approved" without an execution when App State returns the previous value
  right after a write (seen on a tenant: 2 of 6 single approvals). A read-back that lags is retried and then trusted;
  only a different decision counts as a conflict. Each decision attempt writes its own claim key and the earliest
  claim wins; a decision that read "pending" before another finished is refused instead of overwriting it; a losing
  attempt puts the approval back to pending; an "approved" record left without an execution for 2 minutes can be
  decided again.
- Resolving or closing an incident withdraws its pending approvals with a journal note ("Incident resolved; request
  withdrawn … Nothing was executed.").
- Heartbeats are one key per agent, so agents reporting at once no longer erase each other.

### Changed
- Storage: incidents written from this version keep their journal outside the body. Incidents with an inline journal
  (0.3.5 and older) still read correctly and are migrated on their next change; `heartbeats` is still read.
  The `scenario` export includes the new `journal:`, `claim:` and `heartbeat:` keys.

### Known limitation
- App State offers no compare-and-set (`@dynatrace-sdk/client-state`: `setAppState` is a plain PUT, no version or
  ETag). Journal appends are now loss-free; field updates and approval decisions are best-effort: two writers within
  a few requests of each other can still, rarely, lose a field change or both pass the claim check. Concurrent SLO
  snapshot writes are unchanged.

## [0.3.5] - 2026-12-02

### Fixed (hostile review)
- An approval executes once: the decision is saved and read back before the executor runs, and an executor error is
  recorded instead of leaving the approval pending.
- Approving re-checks the pause and the current policy; an approval decided after its deadline releases the SLO freeze
  proposal and is journaled.
- The environment that sets the autonomy level comes from the incident, not from the caller.
- A missing or malformed confidence counts as low, so an L3 action then needs approval; `80%` is accepted as 0.8.
- Incident ids get a random suffix, so two problems opened in the same second no longer overwrite each other.
- Pending approvals are de-duplicated per action, target and environment, and the other incident's journal says so.
- Incidents stay under a size budget (text, hypotheses and journal trimmed) to respect the App State limit.
- The SLO Agent marks a freeze as proposed only when an approval was really requested, and keeps a freeze decided
  while it was evaluating. A repeated recommendation is written once per incident (a pause no longer floods journals).

### Changed
- Docs match the code: AI cost per agent, Governance and Post-mortem triggers in the agent catalog, post-mortem
  corrective actions (ITSM problem tasks are planned), app-function operations, package version.

### Known limitation
- App State has no compare-and-set: concurrent workflow runs writing the same incident can still lose a journal entry.
  (Journal loss fixed in 0.3.6; field updates remain best-effort.)

## [0.3.4] - 2026-12-02

### Added
- BPMN 2.0 diagrams of every agent, the multi-agent investigation, the Action Gateway and a major incident end to end,
  in English, in the in-app Help (*The agents*) and on the project page (*Design*).

### Fixed
- Mission Control's activity feed shows the autonomy level chip next to the actor instead of below it.

## [0.3.3] - 2026-12-02

### Fixed
- The Action Gateway keeps one open approval per action and target, so concurrent agent runs never ask twice.
- Incidents record when Dynatrace detected the problem (`event.start`), so *detection to declaration* is filled.
- The Post-mortem Agent receives computed durations and counts and is told to quote them, instead of deriving them
  from timestamps (a draft had reported 81 minutes for a 21-minute incident).

## [0.3.2] - 2026-12-02

### Added
- `scenario` function op `export`, and an offline preview mode (`?snapshot=1`) to review a tenant's ACC records
  outside Dynatrace. The export stays local; it is never committed.

### Fixed
- Verdicts keep no markdown markers or leading dashes; long hypotheses are shortened on Mission Control.

## [0.3.1] - 2026-12-02

### Fixed
- The Remediation Agent now names its target (`action|target`, e.g. `feature-flag-off|fast-capture`), so approvals
  show the flag or release instead of the problem id.
- Pending approvals past their deadline are expired by the Governance Agent and noted in the journal; a rejected or
  expired freeze proposal is released so the SLO Agent can propose again.
- Lint findings (deprecated `NumberInput` and icon, unsafe stringification, redundant types) resolved.

## [0.3.0] - 2026-12-02

### Added
- Incident lifecycle: an executed mitigation (flag off, rollback, restart, scale) moves its incident to
  *monitoring recovery*; an approved freeze marks the SLO as frozen, an unfreeze lifts it.
- The Governance Agent resolves ACC incidents whose Dynatrace problem closed, which hands them to the Post-mortem
  Agent. **Cost:** one extra DQL per governance run while real incidents are open (~3 MB on the trial tenant).

## [0.2.2] - 2026-12-02

### Added
- `status` app function: counts and last agent runs, used to verify an installation.
- Agent summaries written by Dynatrace Intelligence are rendered as markdown and labelled as agent output.
- In-app Help generated from `docs/help/*.md`; unit tests for the policy, gateway, SLO math, commander and coverage.

### Fixed
- The SRE Agent verdict parser now accepts an em dash after **Verdict**.

## [0.2.1] - 2026-12-02

### Added
- Five agent workflows (`ACC · Incident Commander / SLO / Governance / Post-mortem / Coverage Agent`), generated by
  `scripts/gen-workflows.mjs` and installed by `scripts/install-agents.mjs`.
- The Action Gateway records action ids outside the catalog as recommendations (L1).

## [0.2.0] - 2026-12-02

### Added
- Core domain: incidents and journal, autonomy policy L0–L3 per action and environment, Action Gateway with a
  simulated executor, approvals with expiry, SLO burn math, coverage evaluation, post-mortem drafts, demo scenario.
- Screens: Mission Control (lenses, wall mode), incident and agents' war room, Approvals, SLOs, Governance,
  Post-mortems, Coverage, Agents (RACI), Settings.
- App functions `gateway` and `scenario`; custom workflow actions `record`, `request-action`, `evaluate`.
- **Cost:** Mission Control runs two problem queries every 2 minutes while visible (~16.8 MB per refresh on the trial
  tenant). Scopes added: `storage:*:read` (events, bizevents, smartscape), `state:app-states:*`, `slo:slos:read`,
  `automation:workflows:read`, `automation:workflows:run`.

## [0.1.0] - 2026-12-02

### Added
- First deployment: app skeleton and identity.
