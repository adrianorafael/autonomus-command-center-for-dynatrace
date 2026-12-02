#!/usr/bin/env node
/**
 * Generates the ACC agent workflow definitions into workflows/*.workflow.json.
 *
 * Every agent is a Dynatrace workflow with at least one Dynatrace Intelligence step. Action inputs
 * were taken from the Dynatrace templates installed on the tenant (2026-12-02):
 *  - dynatrace.davis.workflow.actions:run-agent  { agent, agentTemplate, agentType, builtIn, prompt, supplementary } → result.text
 *    (SRE Agent template, agent "dt-system-incident-agent")
 *  - dynatrace.davis.workflow.actions:prompt-generative-ai { config, prompt, instruction, supplementary, autoTrim } → result.text
 *    (Alert Reduction, Kubernetes Troubleshooting templates)
 *  - davis-problem event trigger fields (SRE Agent template)
 * ACC's own actions: my.autonomous.command.center:record | request-action | evaluate.
 *
 * Usage: node scripts/gen-workflows.mjs [--app-id my.autonomous.command.center]
 */
import { mkdirSync, writeFileSync } from "node:fs";

const args = process.argv.slice(2);
const appId = args.includes("--app-id") ? args[args.indexOf("--app-id") + 1] : "my.autonomous.command.center";
const A = (name) => `${appId}:${name}`;
const DI_GEN = "dynatrace.davis.workflow.actions:prompt-generative-ai";
const DI_AGENT = "dynatrace.davis.workflow.actions:run-agent";
const VERSION = "acc-workflows v1";

const task = (name, action, input, y, predecessors = [], extra = {}) => ({
  name,
  action,
  input,
  position: { x: 0, y },
  predecessors,
  ...(predecessors.length ? { conditions: { states: Object.fromEntries(predecessors.map((p) => [p, "SUCCESS"])), ...(extra.custom ? { custom: extra.custom } : {}) } } : {}),
  ...(extra.description ? { description: extra.description } : {}),
  ...(extra.waitBefore ? { waitBefore: extra.waitBefore } : {}),
  ...(extra.retry ? { retry: extra.retry } : {}),
});

const gen = (prompt, instruction, supplementary) => ({ config: "disabled", prompt, instruction, supplementary, autoTrim: true });

const schedule = (trigger) => ({ schedule: { isActive: true, trigger, rule: null, filterParameters: {} } });

const ACTIONS =
  "feature-flag-off, rollback-deployment, restart-workload, scale-workload, notify-owner, open-war-room, freeze-deployments";

const SRE_PROMPT = `Run a root cause analysis for problem with the id {{ event()["display_id"] }}.

Work outwards from the affected entities: their error and warning logs, the distributed traces of any service among them, the triggering metric's own time series, and how often the same alert already fired against the same entity in the last 24-48h. Recent deployments and feature flag changes are prime suspects.

Answer in this structure:

**Verdict** - one self-contained sentence: what kind of problem this is, what is happening, to which entity, since when.

## Root Cause Reasoning
Two to four sentences from cause to symptom.

## Recommendations
The remediating measures you recommend, most effective first.

## Evidence and findings
The facts behind the verdict, each with the entity, the value or timestamp and a relative link to its source.

## Additional instructions
- Start the response with the exact characters **Verdict**.
- Never invent an ID, never write an absolute URL with a host name.
- Use at most 20 tool calls, then write the report.
- Keep the report under 600 words and end with a finished report.`;

const workflows = [
  {
    file: "incident-commander-agent",
    title: "ACC · Incident Commander Agent",
    description: `Opens an ACC incident for each Davis problem, orchestrates the Dynatrace SRE Agent for major incidents, records the verdict, picks a remediation with Dynatrace Intelligence and hands it to the ACC Action Gateway. [${VERSION}]`,
    hourlyExecutionLimit: 30,
    trigger: {
      eventTrigger: {
        isActive: true,
        triggerConfiguration: {
          type: "davis-problem",
          value: {
            analysisReady: true,
            categories: { availability: true, custom: true, error: true, monitoringUnavailable: true, slowdown: true, resource: true },
            // Excludes duplicates and the Command Center simulator's synthetic problems on shared demo tenants.
            customFilter: 'dt.davis.is_duplicate == false and not matchesValue(event.name, "[SIM]*")',
            entityTags: {},
            entityTagsMatch: "all",
            onProblemClose: false,
            problemOpenDuration: null,
            severityThreshold: null,
            triggerOn: null,
            triggerOnUpdateFields: [],
          },
        },
      },
    },
    tasks: [
      task(
        "open_incident",
        A("record"),
        {
          op: "open-incident",
          problemId: '{{ event()["event.id"] }}',
          displayId: '{{ event()["display_id"] }}',
          title: '{{ event()["event.name"] }}',
          category: '{{ event()["event.category"] }}',
          affectedUsers: '{{ event()["dt.davis.affected_users_count"] | default(0) }}',
          startedAt: '{{ event()["event.start"] }}',
        },
        1,
        [],
        { description: "Opens (or finds) the ACC incident and decides severity and whether it is major" },
      ),
      task("call_sre_agent", DI_AGENT, { agent: "dt-system-incident-agent", agentTemplate: "dt-system-incident-agent", agentType: "incident-agent", builtIn: true, prompt: SRE_PROMPT, supplementary: "" }, 2, ["open_incident"], {
        custom: '{{ result("open_incident")["major"] and not result("open_incident")["existing"] }}',
        waitBefore: 30,
        description: "Dynatrace SRE Agent (orchestrated, not re-implemented): root cause analysis for major incidents",
      }),
      task("record_finding", A("record"), { op: "add-finding", incidentId: '{{ result("open_incident")["incidentId"] }}', agent: "sre-agent", text: '{{ result("call_sre_agent")["text"] }}', confidence: "0.8" }, 3, ["call_sre_agent"], {
        description: "Writes the verdict and recommendations into the agents' war room",
      }),
      task(
        "choose_action",
        DI_GEN,
        gen(
          "Choose the single best remediation for this incident.",
          `You are the Remediation Agent of an autonomous NOC. From the SRE Agent report, choose exactly one action from this list: ${ACTIONS}. Answer on one line in the form action|target and nothing else, where target is the exact feature flag key, release, workload or service the action applies to, as named in the report. Examples: feature-flag-off|new-pricing-engine · rollback-deployment|checkout-service v2.31.0 · notify-owner|checkout-service. If nothing clearly applies, answer notify-owner|<affected service>.`,
          '{{ result("call_sre_agent")["text"] }}',
        ),
        4,
        ["record_finding"],
        { description: "Dynatrace Intelligence maps the verdict to one action of the catalog" },
      ),
      task(
        "request_action",
        A("request-action"),
        {
          incidentId: '{{ result("open_incident")["incidentId"] }}',
          action: '{{ result("choose_action")["text"] | trim }}',
          environment: "production",
          target: '{{ event()["display_id"] }}', // fallback when the answer carries no "|target"
          reason: '{{ result("record_finding")["hypothesis"] }}',
          requestedBy: "remediation-agent",
          confidence: "0.8",
        },
        5,
        ["choose_action"],
        { description: "The Action Gateway applies the autonomy policy: L2 asks the owner, L3 executes and informs" },
      ),
      task(
        "status_summary",
        DI_GEN,
        gen(
          "Write the stakeholder update for this incident.",
          "Write a three-sentence status update for business stakeholders: what is affected, the most likely cause, and what happens next. Plain English, no jargon, no names of people.",
          '{{ result("call_sre_agent")["text"] }}',
        ),
        6,
        ["record_finding"],
        { description: "Dynatrace Intelligence writes the stakeholder update" },
      ),
      task("post_summary", A("record"), { op: "attach-summary", target: "incident", incidentId: '{{ result("open_incident")["incidentId"] }}', agent: "incident-commander", text: '{{ result("status_summary")["text"] }}' }, 7, ["status_summary"], {
        description: "Posts the update to the journal",
      }),
    ],
  },
  {
    file: "slo-agent",
    title: "ACC · SLO Agent",
    description: `Evaluates every SLO through the SLO API, ranks error budget burn, proposes a deployment freeze (L2, owner approval) for at-risk SLOs and explains them with Dynatrace Intelligence. Every 30 minutes. [${VERSION}]`,
    hourlyExecutionLimit: 10,
    trigger: schedule({ type: "interval", intervalMinutes: 30 }),
    tasks: [
      task("evaluate_slos", A("evaluate"), { step: "slo" }, 1, [], { description: "SLO API evaluation, burn rate and freeze proposals" }),
      task(
        "explain",
        DI_GEN,
        gen(
          "Explain the SLO status to the application owners.",
          "For each SLO that is at risk or exhausted, explain in one or two sentences what the numbers mean and why a deployment freeze is or is not proposed. End with one sentence on the healthiest SLOs. Plain English.",
          '{{ result("evaluate_slos")["summary"] }}',
        ),
        2,
        ["evaluate_slos"],
        { description: "Dynatrace Intelligence explains the evaluation" },
      ),
      task("save_explanation", A("record"), { op: "attach-summary", target: "slo", text: '{{ result("explain")["text"] }}' }, 3, ["explain"]),
    ],
  },
  {
    file: "governance-agent",
    title: "ACC · Governance Agent",
    description: `Keeps ITIL records in the customer's ITSM: an incident for every ACC incident (simulated until a ServiceNow or Jira connection is configured). Writes work notes with Dynatrace Intelligence. Every 5 minutes. [${VERSION}]`,
    hourlyExecutionLimit: 15,
    trigger: schedule({ type: "interval", intervalMinutes: 5 }),
    tasks: [
      task("sync", A("evaluate"), { step: "governance" }, 1, [], { description: "Creates missing ITSM incidents through the Action Gateway" }),
      task(
        "work_note",
        DI_GEN,
        gen("Write an ITSM work note.", "Write one short ITSM work note summarizing how many incident records were created in this sync and why ACC keeps official records in the ITSM.", '{{ result("sync") }}'),
        2,
        ["sync"],
        { custom: '{{ result("sync")["created"] > 0 }}', description: "Dynatrace Intelligence writes the work note when records were created" },
      ),
      task("heartbeat", A("record"), { op: "heartbeat", agent: "governance-agent", outcome: "success", message: 'ITSM sync: {{ result("sync")["created"] }} incident record(s) created' }, 3, ["sync"]),
    ],
  },
  {
    file: "postmortem-agent",
    title: "ACC · Post-mortem Agent",
    description: `Drafts a blameless post-mortem for each resolved ACC incident: structure from the journal, narrative from Dynatrace Intelligence, business events suggested when impact was only estimated. Hourly. [${VERSION}]`,
    hourlyExecutionLimit: 4,
    trigger: schedule({ type: "interval", intervalMinutes: 60 }),
    tasks: [
      task("context", A("evaluate"), { step: "postmortem" }, 1, [], { description: "Drafts the structure and returns the incident journal" }),
      task(
        "narrative",
        DI_GEN,
        gen(
          "Write the summary of a blameless post-mortem.",
          "From the FACTS and the incident journal, write the summary paragraph of a blameless post-mortem: what happened, for how long, the business impact, the cause, and how it was mitigated. Quote durations and counts exactly as given in FACTS; never compute your own. Describe systems and decisions, never people; use roles instead of names. No heading. Maximum 120 words.",
          '{{ result("context")["context"] }}',
        ),
        2,
        ["context"],
        { custom: '{{ result("context")["incidentId"] != "" }}', description: "Dynatrace Intelligence writes the narrative" },
      ),
      task("save", A("record"), { op: "attach-summary", target: "postmortem", postmortemId: '{{ result("context")["postmortemId"] }}', text: '{{ result("narrative")["text"] }}' }, 3, ["narrative"]),
    ],
  },
  {
    file: "coverage-agent",
    title: "ACC · Coverage Agent",
    description: `Finds observability gaps (hosts, technologies, RUM, business events, SLOs) from Smartscape and Grail and summarizes them with Dynatrace Intelligence. Recommendations only (L1). Daily. [${VERSION}]`,
    hourlyExecutionLimit: 2,
    trigger: schedule({ type: "cron", cron: "17 6 * * *" }),
    tasks: [
      task("scan", A("evaluate"), { step: "coverage" }, 1, [], { description: "Smartscape node counts, business event providers and SLO count" }),
      task(
        "summary",
        DI_GEN,
        gen(
          "Summarize observability coverage for the observability lead.",
          "In at most four sentences, say which gaps matter most for incident response and in what order to close them. Plain English.",
          '{{ result("scan")["summary"] }}',
        ),
        2,
        ["scan"],
        { description: "Dynatrace Intelligence prioritizes the gaps" },
      ),
      task("save", A("record"), { op: "attach-summary", target: "coverage", text: '{{ result("summary")["text"] }}' }, 3, ["summary"]),
    ],
  },
];

mkdirSync("workflows", { recursive: true });
for (const w of workflows) {
  const tasks = Object.fromEntries(w.tasks.map((t) => [t.name, t]));
  const body = { title: w.title, description: w.description, isPrivate: false, type: "STANDARD", hourlyExecutionLimit: w.hourlyExecutionLimit, trigger: w.trigger, tasks };
  writeFileSync(`workflows/${w.file}.workflow.json`, JSON.stringify(body, null, 2) + "\n");
  console.log(`workflows/${w.file}.workflow.json  (${w.tasks.length} tasks)`);
}
