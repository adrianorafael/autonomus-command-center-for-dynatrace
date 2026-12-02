<!-- id: overview -->
# What the Autonomous Command Center does

The Autonomous Command Center (ACC) is an autonomous NOC inside Dynatrace. **Agents run the incidents; people watch,
approve what only a person should approve, and join the human war room when it is needed.**

- **Agents are Dynatrace workflows.** Each one has at least one Dynatrace Intelligence step (`run-agent`,
  `prompt-generative-ai`). You see them, and can change them, in the Workflows app under the title prefix `ACC ·`.
- **The SRE Agent is Dynatrace's own.** ACC calls it (`dt-system-incident-agent`) for every major incident and keeps
  its verdict in the agents' war room. ACC never re-implements it.
- **One exit for side effects: the Action Gateway.** Every action an agent wants to take is written to the journal
  first and then recorded (L0/L1), sent for approval (L2) or executed and reported (L3), according to the autonomy
  policy in Settings.
- **ACC is not an ITSM.** Incidents, problems and changes are recorded in your ServiceNow or Jira; ACC keeps the
  references and shows whether they are in sync.

Three lenses share one screen: **NOC** (availability and performance), **SOC** (security signals) and **BOC**
(business impact: orders, checkout, revenue).

> **This is version 0.x.** The Action Gateway uses a **simulated executor**: policy, approvals, journal and audit are
> real, the final effect on the target system is not. ITSM numbers are placeholders until a connection exists.
