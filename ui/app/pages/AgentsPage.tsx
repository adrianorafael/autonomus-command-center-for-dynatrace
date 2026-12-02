/**
 * Agent team — "Which agents exist, are they healthy, and who is accountable?"
 * A KPI strip, then the grid of agents (focal point): every card has the same anatomy, so success
 * rate and last run compare at a glance; the card that needs attention gets the warning outline.
 * Figures come from the agents' workflow executions on this tenant and from App State heartbeats;
 * the RACI below keeps accountability explicit.
 */
import React, { useState } from "react";
import { PageLayout, Flex, Grid } from "@dynatrace/strato-components/layouts";
import { Heading, Text } from "@dynatrace/strato-components/typography";
import { DataTable } from "@dynatrace/strato-components/tables";
import { MessageContainer } from "@dynatrace/strato-components/content";
import { ToggleButtonGroup } from "@dynatrace/strato-components/forms";
import { AiIcon, BarChartIcon } from "@dynatrace/strato-icons";
import Colors from "@dynatrace/strato-design-tokens/colors";
import { useAcc } from "../data/AccContext";
import { Panel, Subtle } from "../components/ui";
import { AGENTS } from "../core/agents";
import { AgentCard, Dot, ORIGIN_TEXT, type Tone, type WfLoad } from "../components/agents/AgentCard";
import { AgentsSummary } from "../components/agents/AgentsSummary";
import { useAgentWorkflows, useExecutions } from "../components/agents/useAgentWorkflows";
import { RANGES, type RangeId } from "../components/agents/executionStats";

/** Display order of the mockup: command, investigation, records, budgets, action, learning, coverage, external. */
const ORDER = ["incident-commander", "sre-agent", "remediation-agent", "governance-agent", "slo-agent", "postmortem-agent", "coverage-agent", "external-agent"];
const ordered = [...AGENTS].sort((a, b) => (ORDER.indexOf(a.id) + 1 || 99) - (ORDER.indexOf(b.id) + 1 || 99));

const LEGEND_STATES: { tone: Tone; text: string }[] = [
  { tone: "working", text: "working" },
  { tone: "waiting", text: "waits for a person" },
  { tone: "done", text: "succeeded" },
  { tone: "failed", text: "failed" },
  { tone: "idle", text: "idle" },
];

const Swatch = ({ kind }: { kind: "acc" | "dynatrace" | "external" }) => (
  <span
    aria-hidden
    style={{
      display: "inline-block",
      width: 12,
      height: 12,
      borderRadius: 3,
      background: kind === "acc" ? Colors.Background.Container.Neutral.Emphasized : kind === "dynatrace" ? Colors.Background.Container.Primary.Emphasized : "transparent",
      border: kind === "external" ? `1px dashed ${Colors.Border.Neutral.Default}` : undefined,
    }}
  />
);

export const AgentsPage = () => {
  const { offline, heartbeats } = useAcc();
  const [range, setRange] = useState<RangeId>("24h");
  const { wfs, error } = useAgentWorkflows(offline);
  const { runs, loading, error: execError } = useExecutions(wfs, range);
  const find = (title: string) => (title ? wfs?.find((w) => w.title === title) : undefined);
  const { label: rangeLabel, per, ms: rangeMs } = RANGES[range];
  const load: WfLoad = error ? "error" : wfs === undefined ? "loading" : "ready";
  // Several catalog agents run as steps of one workflow: the first agent with that title owns its numbers.
  const owner = (title: string) => AGENTS.find((x) => x.workflowTitle === title);

  return (
    <PageLayout.Content>
      <Flex flexDirection="column" padding={24} gap={16}>
        <AgentsSummary agents={AGENTS} find={find} runs={runs} heartbeats={heartbeats} rangeLabel={rangeLabel} offline={offline} loading={loading || load === "loading"} />

        {offline && (
          <MessageContainer variant="neutral">
            <MessageContainer.Description>Offline preview: workflows and executions are read from the tenant when the app runs in Dynatrace. Heartbeats come from App State.</MessageContainer.Description>
          </MessageContainer>
        )}
        {(error || execError) && (
          <MessageContainer variant="critical">
            <MessageContainer.Description>Could not read {error ? "workflows" : "executions"}: {error ?? execError}</MessageContainer.Description>
          </MessageContainer>
        )}

        <Flex justifyContent="space-between" alignItems="center" gap={12} flexWrap="wrap">
          <Flex alignItems="center" gap={16} flexWrap="wrap">
            <Flex alignItems="center" gap={8}>
              <AiIcon />
              <Heading level={5}>Agent team</Heading>
              <Subtle>· {AGENTS.length} in the catalog</Subtle>
            </Flex>
            <Flex alignItems="center" gap={12} flexWrap="wrap">
              {(["acc", "dynatrace", "external"] as const).map((k) => (
                <Flex key={k} alignItems="center" gap={6}>
                  <Swatch kind={k} />
                  <Subtle>{k === "dynatrace" ? "Dynatrace, orchestrated" : k === "external" ? "External via MCP" : ORIGIN_TEXT[k]}</Subtle>
                </Flex>
              ))}
            </Flex>
            <Flex alignItems="center" gap={12} flexWrap="wrap">
              {LEGEND_STATES.map((s) => (
                <Flex key={s.tone} alignItems="center" gap={6}>
                  <Dot tone={s.tone} hollow={s.tone === "idle"} />
                  <Text textStyle="small">{s.text}</Text>
                </Flex>
              ))}
            </Flex>
          </Flex>
          <Flex alignItems="center" gap={8}>
            <Flex alignItems="center" gap={4} style={{ color: Colors.Text.Neutral.Subdued }}>
              <BarChartIcon />
              <Subtle>bars: {per}</Subtle>
            </Flex>
            <ToggleButtonGroup value={range} onChange={(v: string) => setRange(v as RangeId)}>
              {(Object.keys(RANGES) as RangeId[]).map((r) => (
                <ToggleButtonGroup.Item key={r} value={r}>
                  {RANGES[r].label}
                </ToggleButtonGroup.Item>
              ))}
            </ToggleButtonGroup>
          </Flex>
        </Flex>

        <Grid gridTemplateColumns="repeat(auto-fill, minmax(380px, 1fr))" gap={12}>
          {ordered.map((a) => {
            const wf = find(a.workflowTitle);
            const own = owner(a.workflowTitle);
            const stepOf = own && own.id !== a.id ? own.name : undefined;
            return (
              <AgentCard
                key={a.id}
                a={a}
                wf={wf}
                run={wf ? runs[wf.id] : undefined}
                stepOf={stepOf}
                hb={heartbeats[a.id]}
                offline={offline}
                load={load}
                loadingRuns={loading}
                rangeLabel={rangeLabel}
                rangeMs={rangeMs}
                per={per}
              />
            );
          })}
        </Grid>

        <Panel title="Responsibility matrix (RACI)" question="Who is Responsible, Accountable, Consulted and Informed for each agent's work?">
          <DataTable
            data={ordered}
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
