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
problem is resolved the Post-mortem Agent drafts the review, and corrective actions become ITSM problem tasks.

The diagrams below come from the design blueprint. Lanes: Dynatrace Intelligence, the ACC agent, the person, ITSM,
DevOps and collaboration tools. Amber tasks are approval points.
