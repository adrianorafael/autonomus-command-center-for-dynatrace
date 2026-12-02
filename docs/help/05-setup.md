<!-- id: setup -->
# Setup

1. **Deploy the app** (`npx dt-app deploy`) and grant its scopes.
2. **Install the agent workflows** with an administrator platform token (`automation:workflows:read`,
   `automation:workflows:write`):
   `DT_ENVIRONMENT=https://YOUR-ENVIRONMENT.apps.dynatrace.com DT_PLATFORM_TOKEN=… node scripts/install-agents.mjs`.
   Apps may not hold the workflow write scope, so this is a script, not a button.
3. **Authorize the workflows' actor** in the Workflows app (Settings → Authorization) for the app's actions, Dynatrace
   Intelligence, SLOs and Grail reads. Dynatrace Intelligence needs generative AI enabled and AI Units in your contract.
4. **Open Settings** in ACC, review the autonomy policy, the major-incident criteria and the approval timeout.
5. Optional: **load the demonstration scenario** (Settings) to explore every screen; remove it when done.

The Incident Commander ignores Davis duplicates and, on demo tenants that run the Command Center simulator, problems
whose name starts with `[SIM]`. Change the trigger filter in the workflow if you want a different scope.
