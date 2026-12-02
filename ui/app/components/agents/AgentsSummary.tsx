/**
 * KPI strip of the Agents screen: active agents, executions, success rate, time per execution and
 * agent heartbeats. Workflows shared by several catalog agents are counted once. AI Unit consumption
 * has no data source the app can read, so it is said to be not connected instead of being estimated.
 */
import React from "react";
import { Flex, Grid, Surface } from "@dynatrace/strato-components/layouts";
import { Text } from "@dynatrace/strato-components/typography";
import { ProgressCircle } from "@dynatrace/strato-components/content";
import Colors from "@dynatrace/strato-design-tokens/colors";
import type { AgentInfo } from "../../core/agents";
import type { AgentHeartbeats } from "../../core/model";
import { percentile, rateText, runtimeText, successRate } from "./executionStats";
import type { WfInfo, WfRun } from "./useAgentWorkflows";
import { originOf } from "./AgentCard";

const Cell = ({ label, children, hint, first }: { label: string; children: React.ReactNode; hint?: React.ReactNode; first?: boolean }) => (
  <Flex
    flexDirection="column"
    gap={4}
    style={{ padding: first ? "8px 16px 8px 0" : "8px 16px", minWidth: 0, borderLeft: first ? undefined : `1px solid ${Colors.Border.Neutral.Default}` }}
  >
    <Text textStyle="small" style={{ color: Colors.Text.Neutral.Subdued, textTransform: "uppercase", letterSpacing: "0.08em", fontSize: 11 }}>
      {label}
    </Text>
    {children}
    {hint && (
      <Text textStyle="small" style={{ color: Colors.Text.Neutral.Subdued }}>
        {hint}
      </Text>
    )}
  </Flex>
);

const Big = ({ children, color }: { children: React.ReactNode; color?: string }) => (
  <Text style={{ fontSize: 30, lineHeight: "36px", fontWeight: 600, fontVariantNumeric: "tabular-nums", color }}>{children}</Text>
);

export const AgentsSummary = ({
  agents,
  find,
  runs,
  heartbeats,
  rangeLabel,
  offline,
  loading,
}: {
  agents: AgentInfo[];
  find: (title: string) => WfInfo | undefined;
  runs: Record<string, WfRun>;
  heartbeats: AgentHeartbeats;
  rangeLabel: string;
  offline: boolean;
  loading: boolean;
}) => {
  const active = agents.filter((a) => {
    const wf = find(a.workflowTitle);
    return wf && wf.isDeployed !== false;
  }).length;
  const byOrigin = { acc: 0, dynatrace: 0, external: 0 };
  agents.forEach((a) => byOrigin[originOf(a)]++);

  // Unique workflows behind the catalog.
  const wfIds = Array.from(new Set(agents.map((a) => find(a.workflowTitle)?.id).filter((x): x is string => !!x)));
  const known = wfIds.map((id) => runs[id]).filter((r): r is WfRun => !!r);
  const have = known.length > 0 && known.length === wfIds.length;
  const total = have ? known.reduce((s, r) => s + (r.total ?? 0), 0) : undefined;
  const success = have ? known.reduce((s, r) => s + (r.success ?? 0), 0) : undefined;
  const errors = have ? known.reduce((s, r) => s + (r.errors ?? 0), 0) : undefined;
  const rate = successRate(success, errors);
  const capped = known.some((r) => r.capped);
  // Mean, median and p95 over the pooled runtimes of the finished executions read.
  const pooled = known.flatMap((r) => r.sample.runtimes).sort((a, b) => a - b);
  const mean = pooled.length > 0 ? pooled.reduce((s, x) => s + x, 0) / pooled.length : undefined;

  const dayAgo = Date.now() - 24 * 3600_000;
  const reporting = agents.filter((a) => {
    const t = heartbeats[a.id]?.lastRunAt;
    return t !== undefined && Date.parse(t) >= dayAgo;
  }).length;
  const failedReports = agents.filter((a) => heartbeats[a.id]?.lastOutcome === "error").length;

  const dash = offline ? "—" : loading && !have ? "…" : "—";

  return (
    <Surface style={{ padding: "8px 16px" }}>
      <Grid gridTemplateColumns="repeat(auto-fit, minmax(200px, 1fr))" gap={0} style={{ rowGap: 16 }}>
        <Cell label="Active agents" first hint={`${byOrigin.acc} ACC · ${byOrigin.dynatrace} Dynatrace · ${byOrigin.external} external`}>
          <Flex alignItems="baseline" gap={6}>
            <Big>{offline ? "—" : active}</Big>
            <Text style={{ color: Colors.Text.Neutral.Subdued }}>of {agents.length}</Text>
          </Flex>
        </Cell>
        <Cell label={`Executions · ${rangeLabel}`} hint={total !== undefined ? `${wfIds.length} agent workflows` : offline ? "read from workflows on the tenant" : undefined}>
          <Big>{total !== undefined ? total.toLocaleString("en-US") : dash}</Big>
        </Cell>
        <Cell label="Success rate" hint={errors !== undefined ? `${errors.toLocaleString("en-US")} ${errors === 1 ? "failure" : "failures"}` : undefined}>
          <Flex alignItems="center" gap={12}>
            {rate !== undefined && <ProgressCircle value={rate} max={100} size="small" color={rate >= 95 ? "success" : "warning"} aria-label={`Success rate ${rateText(rate)}`} />}
            <Big color={rate !== undefined && rate < 95 ? Colors.Text.Warning.Default : undefined}>{rate !== undefined ? rateText(rate) : dash}</Big>
          </Flex>
        </Cell>
        <Cell
          label="Mean time per execution"
          hint={mean !== undefined ? `median ${runtimeText(percentile(pooled, 50))} · p95 ${runtimeText(percentile(pooled, 95))}${capped ? " · sampled" : ""}` : undefined}
        >
          <Big>{mean !== undefined ? runtimeText(mean) : dash}</Big>
        </Cell>
        <Cell label="Heartbeats in 24 h" hint={failedReports > 0 ? `${failedReports} last reported an error · AI Units: not connected` : "AI Unit consumption: not connected"}>
          <Flex alignItems="baseline" gap={6}>
            <Big color={failedReports > 0 ? Colors.Text.Warning.Default : undefined}>{reporting}</Big>
            <Text style={{ color: Colors.Text.Neutral.Subdued }}>of {agents.length} agents</Text>
          </Flex>
        </Cell>
      </Grid>
    </Surface>
  );
};
