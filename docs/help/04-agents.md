<!-- id: agents -->
<!-- diagrams: ic.svg|Incident Commander Agent · BPMN; slo.svg|SLO Agent · BPMN; gov-inc.svg|Governance Agent (incident and problem) · BPMN; gov-chg.svg|Governance Agent (change) · BPMN; pm.svg|Post-mortem Agent · BPMN; cov.svg|Coverage Agent · BPMN; inv.svg|Multi-agent investigation · BPMN; rem.svg|Remediation through the Action Gateway · BPMN; e2e.svg|Major incident end to end; legend.svg|Legend -->
# The agents

| Agent (workflow) | Trigger | Dynatrace Intelligence | Ceiling |
| --- | --- | --- | --- |
| **ACC · Incident Commander Agent** | Davis problem opened (duplicates excluded) | `run-agent` SRE Agent for major incidents, `prompt-generative-ai` to pick the remediation and write the stakeholder update | L3 |
| SRE Agent (Dynatrace) | Called by the Incident Commander | `run-agent` with `dt-system-incident-agent` | L1 |
| **ACC · SLO Agent** | Every 30 minutes | `prompt-generative-ai` explains at-risk SLOs | L2 (freeze needs the owner) |
| **ACC · Governance Agent** | Every 5 minutes | `prompt-generative-ai` writes ITSM work notes | L3 |
| **ACC · Post-mortem Agent** | Hourly, for resolved incidents | `prompt-generative-ai` drafts the narrative | L1 |
| **ACC · Coverage Agent** | Daily | `prompt-generative-ai` prioritizes the gaps | L1 |

The Remediation Agent is a step of the Incident Commander: Dynatrace Intelligence maps the SRE Agent's verdict to
one action of the catalog, and the Action Gateway applies the policy.

**How an incident flows.** A Davis problem triggers the Incident Commander, which opens the ACC incident and decides
severity and lens. For a major incident (P1/P2, or ≥ 500 affected users) it waits for Davis root cause analysis and
calls the SRE Agent. The verdict and recommendations land in the agents' war room; the remediation goes through the
gateway (in production, usually an approval request); the Governance Agent records the ITSM incident; when the
problem is resolved the Post-mortem Agent drafts the review, and lists the corrective actions in the draft (turning them into ITSM problem tasks is planned).

The diagrams below come from the design blueprint. Lanes: Dynatrace Intelligence, the ACC agent, the person, ITSM,
DevOps and collaboration tools. Amber tasks are approval points.

## Process design (BPMN 2.0)

The diagrams below are the **target design** of each agent. The systems they name (ServiceNow, Teams, DevCycle,
Bluebox, CI/CD pipelines, Settings API) are integration points. In 0.x the policy, approvals, journal and audit are
real, the executor is simulated, and ITSM numbers and times in the end-to-end timeline are illustrative. Lanes
marked *Dynatrace Intelligence* are steps run by Dynatrace's own AI; the yellow **APPROVAL · L2** tasks are where a
person decides.
