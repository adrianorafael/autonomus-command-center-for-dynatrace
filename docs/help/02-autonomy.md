<!-- id: autonomy -->
# Autonomy levels and the Action Gateway

| Level | Name | What the agent does |
| --- | --- | --- |
| **L0** | Observe | Watches and records. |
| **L1** | Recommend | Proposes an action; nothing runs. |
| **L2** | Execute with approval | Asks the approver; runs only after **Approve**. Requests expire, and nothing runs on expiry. |
| **L3** | Execute and inform | Runs the action and reports it in the journal. |

The level is set **per action and per environment** in **Settings → Autonomy policy**. Production defaults keep
system changes (feature flag off, rollback, restart, scale, deployment freeze, ITSM change) at **L2**.

The gateway also applies three safety rules:

1. **Global pause** (Settings): every action becomes a recommendation (L1).
2. **Minimum confidence** (default 80%): an L3 action proposed with lower, missing or malformed confidence needs approval.
3. **Environment from the incident**: the caller cannot pick a laxer environment; approving re-checks the pause and the policy, and only one of two simultaneous approvals executes.
4. **Closed catalog**: an action outside the catalog is only recorded as a recommendation.

Colours follow the same meaning everywhere: **amber** means a person decides (L2), **violet** marks agent output
from Dynatrace Intelligence, **green** means executed or covered.
