# Autonomous Command Center for Dynatrace

🌐 **Project page:** https://adrianorafael.github.io/autonomus-command-center-for-dynatrace/

An autonomous NOC built as a native Dynatrace App. **Agents run the incidents; people watch, approve what only a
person should approve, and join the human war room when it is needed.** Every agent is a Dynatrace workflow with at
least one Dynatrace Intelligence step; Dynatrace's own SRE Agent is orchestrated, never re-implemented; every side
effect passes a single Action Gateway governed by explicit autonomy levels; and official ITIL records stay in your
ITSM. Maintained by Adriano Rafael as a demonstration of building a Dynatrace App with AppEngine, Workflows,
Dynatrace Intelligence and the Strato design system, following [developer.dynatrace.com](https://developer.dynatrace.com).

> ⚠️ **Disclaimer**
>
> This app is provided by the developer with **no affiliation with Dynatrace** and **no responsibility** for any
> failures, issues, or consumption of resources and licenses. It is a **study version with no official support**.
>
> Deciding to download and install it in your environment is **at the user's own risk**. You are equally free to
> improve and expand its features.

**Version 0.4.1 — not finished.** The Action Gateway uses a **simulated executor**: policy, approvals, journal and
audit are real, the final effect on the target system is not. ITSM records are placeholders until a connection is
configured.

![Mission Control](docs/assets/screenshots/mission-control.png)

## Overview

| | |
| --- | --- |
| **Agents** | Incident Commander (orchestrates the Dynatrace SRE Agent and picks a remediation), SLO, Governance, Post-mortem and Coverage agents — five workflows titled `ACC · …` |
| **Autonomy** | L0 observe · L1 recommend · L2 execute after approval · L3 execute and inform — per action type and environment |
| **Screens** | Mission Control (wall mode), incident + agents' war room, Approvals, SLOs, Governance, Post-mortems, Coverage, Agents, Settings, Help |
| **Lenses** | NOC, SOC and BOC on one screen |
| **Not** | An ITSM. Incidents, problems and changes are recorded in ServiceNow or Jira |

## Table of Contents

- [Prerequisites](#prerequisites)
- [Installation and Configuration](#installation-and-configuration)
- [Running in Development Mode](#running-in-development-mode)
- [Publishing to Environment (Deploy)](#publishing-to-environment-deploy)
- [Installing the agent workflows](#installing-the-agent-workflows)
- [Publishing to Another Environment](#publishing-to-another-environment)
- [Required OAuth Scopes](#required-oauth-scopes)
- [App Features](#app-features)
- [Important Behaviors](#important-behaviors)
- [Query Cost & Consumption (DPS)](#query-cost--consumption-dps)
- [Relevant File Structure](#relevant-file-structure)
- [Available Scripts](#available-scripts)
- [Troubleshooting](#troubleshooting)

## Prerequisites

- Node.js ≥ 22 (the App Toolkit recommends 24) and npm.
- A Dynatrace SaaS environment (3rd gen) with Grail, Workflows and AppEngine.
- **Dynatrace Intelligence**: generative AI enabled and AI Units in your contract (the agents use `run-agent` and
  `prompt-generative-ai`).
- Permission to deploy apps, and an administrator platform token to install the workflows.

## Installation and Configuration

```bash
git clone https://github.com/adrianorafael/autonomus-command-center-for-dynatrace.git
cd autonomus-command-center-for-dynatrace
npm install
```

Replace `YOUR-ENVIRONMENT` with your own Dynatrace tenant ID. The environment URL has the form
`https://<tenant-id>.apps.dynatrace.com/` — copy it from the address bar of your Dynatrace environment.
Files carrying the placeholder:

| File | Placeholder |
| --- | --- |
| `app.config.json` | `environmentUrl` |
| `env.example` (copy to `.env`, which is gitignored) | `DT_ENVIRONMENT`, `DT_PLATFORM_TOKEN` |

`app.id` is `my.autonomous.command.center`: unsigned apps must use an id starting with `my.`.

## Running in Development Mode

```bash
npx dt-app dev
```

Open the link the terminal prints (not `localhost` directly). Without the Dynatrace runtime — for example
`npx dt-app build && node scripts/preview-server.mjs` — ACC switches to an in-memory **demonstration scenario** and
says so in a banner, so every screen can be reviewed offline.

## Publishing to Environment (Deploy)

```bash
npx dt-app deploy
```

The app appears under **Apps → Autonomous Command Center**. Every deployment needs a higher `app.version`.

## Installing the agent workflows

Apps cannot hold `automation:workflows:write`, so the workflows are installed by a script with an administrator
platform token (`automation:workflows:read`, `automation:workflows:write`):

```bash
node scripts/gen-workflows.mjs
DT_ENVIRONMENT=https://YOUR-ENVIRONMENT.apps.dynatrace.com DT_PLATFORM_TOKEN=<token> node scripts/install-agents.mjs
```

The script creates or updates five workflows by title (`ACC · Incident Commander Agent`, `ACC · SLO Agent`,
`ACC · Governance Agent`, `ACC · Post-mortem Agent`, `ACC · Coverage Agent`). Then, in the Workflows app, authorize
the workflows' actor for this app's actions, Dynatrace Intelligence, SLOs and Grail reads. The Incident Commander
ignores Davis duplicates and problems whose name starts with `[SIM]` (the Command Center simulator).

## Publishing to Another Environment

1. Point `environmentUrl` at the new tenant locally (never commit it), then `npx dt-app deploy`.
2. Install the workflows there with `scripts/install-agents.mjs`.

What does **not** travel: App State (incidents, approvals, post-mortems, policy) is per tenant and starts empty;
the target needs the same Grail tables; its administrator must grant the scopes and enable Dynatrace Intelligence.

## Required OAuth Scopes

| Scope | Why |
| --- | --- |
| `storage:buckets:read` | Any Grail read |
| `storage:events:read` | Live problems on Mission Control (`dt.davis.problems`) |
| `storage:bizevents:read` | Coverage Agent: business event providers |
| `storage:smartscape:read` | Coverage Agent: monitored entities (`smartscapeNodes`) |
| `state:app-states:read` | Incidents, approvals, post-mortems, snapshots, policy |
| `state:app-states:write` | Journal, approvals, policy |
| `state:app-states:delete` | Removing demonstration records |
| `slo:slos:read` | SLO Agent: list and evaluate SLOs |
| `automation:workflows:read` | Agents screen: installed workflows and last runs |
| `automation:workflows:run` | Agents screen: **Run now** |

Adding a scope after release forces every user to re-consent.

## App Features

### Mission Control
KPIs (major incidents, approvals waiting, agents working, SLOs at risk, coverage), incidents in progress with the
leading hypothesis, the agents' activity feed, live Dynatrace problems and their 6-hour trend. Lens filter and wall
mode (full screen, rotating overview).

### Incident and agents' war room
Severity, status, timers and business impact; agents on the incident and their state; the full journal (agents and
people, autonomy level of each action); hypotheses with confidence and evidence; approvals you can decide in place;
official records.

### Approvals
One inbox for every L2 request, with action, target, environment, risk, requester, confidence and deadline, plus the
decision history.

### SLOs
SLO API evaluation by the SLO Agent, burn ranking, error budget left, freeze state and the Dynatrace Intelligence
explanation. Freezes are only proposed; the application owner approves.

### Governance
ITSM references per incident (incident, problem, changes) and sync health; the rules the Governance Agent follows.
The agent also resolves an ACC incident when Dynatrace closes its problem, which hands it to the Post-mortem Agent.

### Post-mortems
Blameless drafts: summary from Dynatrace Intelligence, timeline, cause and factors, what went well/wrong/lucky,
corrective actions and suggested business events when impact could only be estimated.

### Coverage
Score and checks (hosts, processes, Kubernetes, services, RUM, business events, SLOs) with one recommendation per gap
and a prioritized summary.

### Agents
Catalog with each agent's Dynatrace Intelligence step, autonomy ceiling, workflow state, last heartbeat, **Run now**
and the RACI matrix.

### Settings
Autonomy policy per action and environment, global pause, major-incident criteria, approval timeout, minimum
confidence, ITSM and approval channel, demonstration scenario.

### Help
Generated from `docs/help/*.md`, the same text as this README and the project page.
The guide is available in English, Português (BR) and Español (`docs/help/pt-BR`, `docs/help/es`): pick the language
with the **Language** selector; `/help?lang=pt-BR` opens it in that language, and the choice is remembered in the browser.
*The agents* carries the BPMN 2.0 design of every agent, the multi-agent investigation, the Action Gateway and a
major incident end to end (`docs/assets/diagrams/*.svg`, also on the project page). They show the target design;
the systems they name are integration points, and in 0.x the executor is simulated.

## Important Behaviors

- **Simulated executor (0.x).** Approving an action records it and reports success without touching the target.
- **ITSM placeholders.** Governance writes `SIM-INC-…` numbers until a ServiceNow or Jira connection exists.
- **Shared state.** App State is shared by all users of the tenant and has no compare-and-set. Journal entries are
  separate keys, so concurrent runs never lose one; other incident fields are patched on a fresh read (best-effort).
- **400 KB App State limit.** Each incident keeps its newest journal entries, up to 150 or 32 KB (whichever comes first; long AI verdicts fill it sooner); remove demo records when done.
- **SRE Agent only for major incidents** (P1/P2 or ≥ 500 affected users), to keep AI consumption predictable.
- **Approvals expire** (60 minutes by default) and nothing runs on expiry.
- **Global pause** turns every action into a recommendation.
- **Demonstration scenario.** Settings can load a realistic major incident; records are flagged demo and removable.

## Query Cost & Consumption (DPS)

> ⚠️ **Read this before running the app in a production environment.** This app runs live DQL queries against
> Grail and Dynatrace Intelligence actions, which consume Dynatrace Platform Subscription budget and AI Units.
> Understand and measure them to avoid surprises on your bill.

| Factor | Effect | Notes |
| --- | --- | --- |
| **Mission Control lens cards (5 min)** | 🔴 Dominant Grail driver — 1 query (Q6) per refresh, per open tab | Only while the screen is visible |
| **Timeframe** | Q6 reads 24 h of problems | Fixed |
| **SLO screen** | 12 SLO evaluations (budget history + 3 burn windows) when an SLO is selected | No polling; re-runs when the selection or snapshot changes |
| **Coverage screen** | 1 Smartscape query when opened | 0 bytes scanned on the trial tenant |
| **Concurrent users / tabs** | Multiplies linearly | Each tab polls independently |
| **Major incidents** | One `run-agent` + two `prompt-generative-ai` each | AI Units |
| **Agent schedules** | SLO every 30 min, Governance every 5 min, Post-mortem hourly, Coverage daily | SLO and Coverage call `prompt-generative-ai` on every run, Governance only when it created records, Post-mortem only when a resolved incident needs a draft; Governance runs one problem-status DQL (~3 MB) while real incidents are open |

```
GB/month ≈ GB_per_refresh × refreshes_per_hour × hours_per_day × days × concurrent_viewers
cost     ≈ GB/month × your DPS "Grail Query – data analyzed" rate
```

| Scenario | Refreshes/month | GB scanned* |
| --- | --- | --- |
| Mission Control closed most of the day, 5 users, 1 h/day | ~1,800 | ~37 GB |
| Wall mode on one screen, 24/7 | ~8,640 | ~176 GB |
| 5 users with Mission Control open 8 h/day, 22 days | ~10,560 | ~215 GB ⚠️ |

\* Measured on the trial tenant: Q6 ≈ 20.4 MB per refresh (24 h of problems, busy with simulated problems). Small
environments scan less. Multiply by your contract's rate — **measure before relying on estimates**: run the queries
in a Notebook, and check **Account Management → Cost & usage**.

Reduce it: close Mission Control when you do not watch it, use wall mode on one screen only, and narrow the
Incident Commander trigger. The queries, verbatim, are in [`ui/app/core/queries.ts`](ui/app/core/queries.ts) and
[`specs/acc-core.md`](specs/acc-core.md).

## Relevant File Structure

```
app.config.json            identity, scopes, the three custom workflow actions
actions/                   record · request-action · evaluate (used by the agent workflows)
api/                       app functions: gateway (Action Gateway), scenario (demo data), status
ui/app/core/               domain: model, autonomy policy, gateway, commander, SLO/coverage math, store
ui/app/pages/              the screens
ui/app/data/               App State provider, live problems (useDql)
workflows/                 generated agent workflow definitions
scripts/                   gen-workflows, install-agents, gen-help, preview-server, screenshot, scan-secrets
specs/acc-core.md          the specification with validated DQL and evidence
docs/                      project page (GitHub Pages) and help sources
```

## Available Scripts

| Command | Does |
| --- | --- |
| `npx dt-app dev` | Development server inside Dynatrace |
| `npx dt-app deploy` | Build and deploy to `environmentUrl` |
| `npm run typecheck` | TypeScript checks for UI and functions |
| `npm test` | Unit tests (policy, gateway, SLO math, commander) |
| `node scripts/gen-workflows.mjs` | Regenerate `workflows/*.workflow.json` |
| `node scripts/install-agents.mjs` | Install or update the agent workflows |
| `node scripts/gen-help.mjs` | Regenerate the in-app help from `docs/help` |
| `node scripts/preview-server.mjs` | Offline preview of `dist/ui` with demonstration data |
| `node scripts/screenshot.mjs <dir>` | Screenshots of every screen (offline preview; needs `playwright`: `npm i -D playwright`) |
| `bash scripts/scan-secrets.sh` | Secret and tenant-data scan before a commit |

## Troubleshooting

| Symptom | Cause and fix |
| --- | --- |
| Agents screen says "workflow not installed" | Run `scripts/install-agents.mjs`; titles must start with `ACC · `. |
| A workflow fails on an ACC task with a permission error | Authorize the workflow actor for the app's actions and App State. |
| SRE Agent task fails ("Operator execute failed", "Forbidden") | Actor lacks AI permissions or generative AI is disabled. |
| The SRE Agent never runs | Only major incidents call it; check Settings and the problem category. |
| No approval appears | The action is L3 or L1 in the policy, or ACC is paused. |
| SLO screen empty | No SLO exists, or the SLO Agent has not run yet (**Run now** on Agents). |
| Deploy rejected because of the version | Raise `app.version`; the same version cannot be deployed twice. |
| Deploy rejected because of `automation:workflows:write` | Remove it; install workflows with the script. |

---

Not affiliated with, endorsed by, or supported by Dynatrace. Provided "as is" for study and demonstration purposes.
Dynatrace and the Dynatrace logo are trademarks of Dynatrace LLC.
