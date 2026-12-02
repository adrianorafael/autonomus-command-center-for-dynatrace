<!-- id: troubleshooting -->
# Troubleshooting

| Symptom | Cause and fix |
| --- | --- |
| Agents screen says "workflow not installed" | Run `scripts/install-agents.mjs`. Titles must start with `ACC · `. |
| A workflow fails on an ACC task with a permission error | Authorize the workflow actor for the app's actions and App State in the Workflows authorization settings. |
| The SRE Agent task fails with "Operator execute failed" or "Forbidden" | The actor lacks AI permissions (`ai:operator:execute`, Davis CoPilot scopes) or generative AI is disabled. |
| The SRE Agent never runs | Only major incidents call it (P1/P2 or ≥ 500 users). Lower the threshold in Settings or check the problem category. |
| Approvals do not appear | The action is L3 or L1 in the policy, or ACC is paused. Check Settings. |
| SLO screen is empty | No SLO exists, or the SLO Agent has not run. Use **Run now** on the Agents screen. |
| Records named `SIM-INC-…` | Simulated ITSM: no connection configured yet (v0.x). |
