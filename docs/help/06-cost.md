<!-- id: cost -->
# Cost and consumption

ACC is designed so that nothing expensive happens when nobody looks and nothing happens twice.

| Driver | When | Size on the trial tenant |
| --- | --- | --- |
| Mission Control problem queries (2 DQL) | every 2 min, only while the screen is open and visible | ~16.8 MB scanned per refresh |
| App State reads | every 15 s while the app is visible | no DPS |
| Coverage Agent (2 DQL) | daily | ~3.9 MB |
| Governance Agent problem status (1 DQL) | every 5 min while real incidents are open | ~3 MB |
| SLO Agent | every 30 min | SLO API evaluations |
| SRE Agent (`run-agent`) | once per **major** incident | AI Units |
| `prompt-generative-ai` | 2 per major incident, 1 per SLO/coverage/post-mortem run, 1 per governance run that created records | AI Units |

Measure in your environment: Notebooks show scanned bytes per query, and **Account Management → Cost & usage**
shows Grail query and AI consumption. Reduce cost by closing Mission Control when not in use, narrowing the
Incident Commander's trigger, or lowering the schedules.
