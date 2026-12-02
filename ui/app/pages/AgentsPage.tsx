/**
 * Agent catalog and health — "Which agents exist, are they installed and healthy, and who is accountable?"
 * Each card pairs the agent's role with its Dynatrace Intelligence step, autonomy ceiling, workflow
 * state on this tenant and last heartbeat. The RACI below makes accountability explicit: a person
 * is always accountable, even when an agent is responsible.
 */
import React, { useEffect, useState } from "react";
import { PageLayout, Flex, Grid, Surface } from "@dynatrace/strato-components/layouts";
import { Heading, Text, Strong } from "@dynatrace/strato-components/typography";
import { Chip } from "@dynatrace/strato-components/content";
import { Button } from "@dynatrace/strato-components/buttons";
import { DataTable } from "@dynatrace/strato-components/tables";
import { showToast } from "@dynatrace/strato-components/notifications";
import { AutomationEngineIcon, PlayIcon } from "@dynatrace/strato-icons";
import Colors from "@dynatrace/strato-design-tokens/colors";
import { workflowsClient } from "@dynatrace-sdk/client-automation";
import { useAcc } from "../data/AccContext";
import { LevelChip, PageTitle, Panel, Subtle } from "../components/ui";
import { ago } from "../components/format";
import { AGENTS, type AgentInfo } from "../core/agents";

interface WfState {
  id: string;
  title: string;
  isDeployed?: boolean;
  lastState?: string;
  lastAt?: string;
}

function useAgentWorkflows(offline: boolean) {
  const [wfs, setWfs] = useState<WfState[] | undefined>(offline ? [] : undefined);
  const [error, setError] = useState<string>();
  useEffect(() => {
    if (offline) return;
    workflowsClient
      .getWorkflows({ search: "ACC ·", limit: 50 })
      .then((r) =>
        setWfs(
          r.results.map((w) => ({
            id: w.id,
            title: w.title,
            isDeployed: w.isDeployed,
            lastState: w.lastExecution?.state,
            lastAt: w.lastExecution?.startedAt ? new Date(w.lastExecution.startedAt).toISOString() : undefined,
          })),
        ),
      )
      .catch((e: unknown) => setError(e instanceof Error ? e.message : String(e)));
  }, [offline]);
  return { wfs, error };
}

const AgentCard = ({ a, wf, offline }: { a: AgentInfo; wf?: WfState; offline: boolean }) => {
  const { heartbeats } = useAcc();
  const hb = heartbeats[a.id];
  const [busy, setBusy] = useState(false);
  const run = async () => {
    if (!wf) return;
    setBusy(true);
    try {
      await workflowsClient.runWorkflow({ id: wf.id, body: { input: {}, params: { startedBy: "ACC agent catalog" } } });
      showToast({ type: "success", title: "Agent started", message: a.workflowTitle });
    } catch (e) {
      showToast({ type: "critical", title: "Could not start the agent", message: e instanceof Error ? e.message : String(e) });
    } finally {
      setBusy(false);
    }
  };
  const installed = !!wf;
  return (
    <Surface style={{ padding: 16, display: "flex", flexDirection: "column", gap: 8, borderTop: `3px solid ${a.orchestrated ? Colors.Border.Primary.Accent : Colors.Charts.Categorical.Color08.Default}` }}>
      <Flex justifyContent="space-between" alignItems="center" gap={8}>
        <Heading level={5}>{a.name}</Heading>
        <LevelChip level={a.maxLevel} />
      </Flex>
      <Text textStyle="small">{a.role}</Text>
      <Subtle>Trigger: {a.trigger}</Subtle>
      <Subtle>Dynatrace Intelligence: {a.intelligence}</Subtle>
      <Flex gap={6} flexWrap="wrap" alignItems="center">
        {a.orchestrated && <Chip size="condensed" color="primary">orchestrated, not re-implemented</Chip>}
        {a.workflowTitle ? (
          <Chip size="condensed" color={installed ? (wf?.isDeployed === false ? "warning" : "success") : "neutral"}>
            {offline ? "workflow: preview" : installed ? `workflow ${wf?.isDeployed === false ? "not deployed" : "installed"}` : "workflow not installed"}
          </Chip>
        ) : (
          <Chip size="condensed">planned</Chip>
        )}
        {wf?.lastState && <Chip size="condensed" color={wf.lastState === "SUCCESS" ? "success" : wf.lastState === "ERROR" ? "critical" : "neutral"}>last run {wf.lastState.toLowerCase()} {ago(wf.lastAt)}</Chip>}
      </Flex>
      {hb && (
        <Text textStyle="small">
          <Strong>Heartbeat {ago(hb.lastRunAt)}:</Strong> {hb.lastOutcome} · {hb.lastMessage}
        </Text>
      )}
      {installed && !a.orchestrated && (
        <Button disabled={busy} onClick={() => void run()} style={{ alignSelf: "flex-start" }}>
          <Button.Prefix>
            <PlayIcon />
          </Button.Prefix>
          Run now
        </Button>
      )}
    </Surface>
  );
};

export const AgentsPage = () => {
  const { offline } = useAcc();
  const { wfs, error } = useAgentWorkflows(offline);
  const find = (title: string) => wfs?.find((w) => title && w.title === title);
  return (
    <PageLayout.Content>
      <Flex flexDirection="column" padding={24} gap={16}>
        <PageTitle
          title="Agents"
          subtitle="Every agent is a Dynatrace workflow with at least one Dynatrace Intelligence step. Side effects only leave through the Action Gateway."
          actions={<Chip size="condensed"><AutomationEngineIcon /> {offline ? "workflows: offline preview" : wfs ? `${wfs.length} ACC workflows on this tenant` : "reading workflows…"}</Chip>}
        />
        {error && <Subtle>Could not read workflows: {error}</Subtle>}
        <Grid gridTemplateColumns="repeat(auto-fill, minmax(340px, 1fr))" gap={12}>
          {AGENTS.map((a) => (
            <AgentCard key={a.id} a={a} wf={find(a.workflowTitle)} offline={offline} />
          ))}
        </Grid>
        <Panel title="Responsibility matrix (RACI)" question="Who is Responsible, Accountable, Consulted and Informed for each agent's work?">
          <DataTable
            data={AGENTS}
            rowId={(r) => r.id}
            fullWidth
            columns={[
              { id: "agent", header: "Agent", accessor: "name", width: 240 },
              { id: "r", header: "Responsible", accessor: (a) => a.raci.responsible, width: 200 },
              { id: "a", header: "Accountable", accessor: (a) => a.raci.accountable, width: 200 },
              { id: "c", header: "Consulted", accessor: (a) => a.raci.consulted, width: 200 },
              { id: "i", header: "Informed", accessor: (a) => a.raci.informed, width: "content" },
            ]}
          />
        </Panel>
      </Flex>
    </PageLayout.Content>
  );
};
