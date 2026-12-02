/**
 * Mission Control — "Is anything on fire, and is someone (or something) on it?"
 * Gestalt: one row of KPIs, then the live incidents the agents are running (largest area), then the
 * raw Dynatrace signal and the agents' activity. Visibility of system status (Nielsen #1): every
 * number links to the screen that explains it.
 */
import React, { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { PageLayout, Flex, Grid, Surface } from "@dynatrace/strato-components/layouts";
import { Heading, Text, Strong } from "@dynatrace/strato-components/typography";
import { ToggleButtonGroup } from "@dynatrace/strato-components/forms";
import { TimeseriesChart } from "@dynatrace/strato-components/charts";
import { DataTable, type DataTableColumnDef } from "@dynatrace/strato-components/tables";
import { Chip } from "@dynatrace/strato-components/content";
import { AgentIcon, CriticalIcon, PendingIcon, ServiceLevelObjectivesIcon, TechnologiesIcon } from "@dynatrace/strato-icons";
import Colors from "@dynatrace/strato-design-tokens/colors";
import { useAcc } from "../data/AccContext";
import { useLiveProblems, useProblemTrend, type LiveProblem } from "../data/problems";
import { Kpi, LevelChip, PageTitle, Panel, SeverityChip, StatusChip, Subtle, AiMark } from "../components/ui";
import { ago, duration, since } from "../components/format";
import { agentName } from "../core/agents";
import { riskOf } from "../core/slo";
import type { Incident, JournalEntry, Lens } from "../core/model";

type LensFilter = "ALL" | Lens;

const problemColumns: DataTableColumnDef<LiveProblem>[] = [
  { id: "id", header: "Problem", accessor: "displayId", width: 140 },
  { id: "name", header: "Title", accessor: "name", width: "content" },
  { id: "category", header: "Category", accessor: "category", width: 160 },
  { id: "start", header: "Open since", accessor: "start", width: 120, cell: ({ rowData }) => <Text>{ago(rowData.start)}</Text> },
];

const IncidentCard = ({ inc, onOpen }: { inc: Incident; onOpen: () => void }) => {
  const working = inc.agents.filter((a) => a.state === "working").length;
  const waiting = inc.agents.filter((a) => a.state === "waiting").length;
  const top = [...inc.hypotheses].filter((h) => h.status !== "discarded").sort((a, b) => b.confidence - a.confidence)[0];
  return (
    <Surface
      as="button"
      onClick={onOpen}
      style={{
        textAlign: "left",
        border: "none",
        font: "inherit",
        color: "inherit",
        cursor: "pointer",
        padding: 16,
        display: "flex",
        flexDirection: "column",
        gap: 10,
        borderLeft: `4px solid ${inc.severity === "P1" || inc.severity === "P2" ? Colors.Border.Critical.Accent : Colors.Border.Warning.Accent}`,
      }}
    >
      <Flex justifyContent="space-between" alignItems="center" gap={8}>
        <Flex gap={6} alignItems="center">
          <SeverityChip severity={inc.severity} />
          <StatusChip status={inc.status} />
          <Chip size="condensed">{inc.lens}</Chip>
        </Flex>
        <Text textStyle="small" style={{ fontVariantNumeric: "tabular-nums" }}>
          {duration(since(inc.declaredAt))}
        </Text>
      </Flex>
      <Heading level={5}>{inc.title}</Heading>
      <Subtle>
        {inc.id} · {inc.services.join(", ") || "no service"} {inc.itsm.incident ? `· ${inc.itsm.incident}` : ""}
      </Subtle>
      {top && (
        <Text textStyle="small">
          <AiMark>Leading hypothesis {Math.round(top.confidence * 100)}%:</AiMark> {top.text.length > 220 ? `${top.text.slice(0, 217)}…` : top.text}
        </Text>
      )}
      <Flex gap={12} alignItems="center" flexWrap="wrap">
        <Text textStyle="small">
          <Strong>{working}</Strong> agents working
        </Text>
        {waiting > 0 && (
          <Text textStyle="small" style={{ color: Colors.Text.Warning.Default }}>
            <Strong>{waiting}</Strong> waiting for a person
          </Text>
        )}
      </Flex>
    </Surface>
  );
};

export const MissionControl = () => {
  const { incidents, approvals, slo, coverage, offline, heartbeats } = useAcc();
  const navigate = useNavigate();
  const [lens, setLens] = useState<LensFilter>("ALL");
  const { problems, loading: pLoading, error: pError } = useLiveProblems(offline);
  const { series, loading: tLoading } = useProblemTrend(offline);

  const open = incidents.filter((i) => i.status !== "resolved" && i.status !== "closed");
  const shown = open.filter((i) => lens === "ALL" || i.lens === lens);
  const pending = approvals.filter((a) => a.status === "pending");
  const atRisk = (slo?.slos ?? []).filter((s) => ["at-risk", "exhausted"].includes(riskOf(s)));
  const agentsWorking = open.reduce((n, i) => n + i.agents.filter((a) => a.state === "working").length, 0);

  const feed = useMemo(() => {
    const all: (JournalEntry & { inc: Incident })[] = [];
    for (const i of incidents) for (const e of i.journal) all.push({ ...e, inc: i });
    return all.sort((a, b) => b.at.localeCompare(a.at)).slice(0, 14);
  }, [incidents]);

  return (
    <PageLayout.Content>
      <Flex flexDirection="column" padding={24} gap={16}>
        <PageTitle
          title="Mission Control"
          subtitle="Agents run the incidents. You watch, and decide what only a person should decide."
          actions={
            <ToggleButtonGroup value={lens} onChange={(v: string) => setLens(v as LensFilter)}>
              <ToggleButtonGroup.Item value="ALL">All lenses</ToggleButtonGroup.Item>
              <ToggleButtonGroup.Item value="NOC">NOC</ToggleButtonGroup.Item>
              <ToggleButtonGroup.Item value="SOC">SOC</ToggleButtonGroup.Item>
              <ToggleButtonGroup.Item value="BOC">BOC</ToggleButtonGroup.Item>
            </ToggleButtonGroup>
          }
        />
        <Grid gridTemplateColumns="repeat(5, minmax(0, 1fr))" gap={12}>
          <Kpi icon={<CriticalIcon />} label="Major incidents" value={open.filter((i) => i.major).length} tone={open.some((i) => i.major) ? "critical" : "success"} hint={`${open.length} open in total`} onClick={() => navigate("/incidents")} />
          <Kpi icon={<PendingIcon />} label="Waiting for you" value={pending.length} tone={pending.length ? "warning" : "success"} hint={pending.length ? "approvals pending" : "nothing to approve"} onClick={() => navigate("/approvals")} />
          <Kpi icon={<AgentIcon />} label="Agents working" value={agentsWorking} tone="ai" hint={`${Object.keys(heartbeats).length} agents reported`} onClick={() => navigate("/agents")} />
          <Kpi icon={<ServiceLevelObjectivesIcon />} label="SLOs at risk" value={atRisk.length} tone={atRisk.length ? "warning" : "success"} hint={`${slo?.slos.length ?? 0} evaluated`} onClick={() => navigate("/slos")} />
          <Kpi icon={<TechnologiesIcon />} label="Observability coverage" value={coverage ? `${coverage.score}%` : "—"} hint={coverage ? `${coverage.items.filter((i) => !i.covered).length} gaps` : "not scanned yet"} onClick={() => navigate("/coverage")} />
        </Grid>

        <Grid gridTemplateColumns="minmax(0, 2fr) minmax(0, 1fr)" gap={16}>
          <Panel title="Incidents in progress" question="What are the agents handling right now?">
            {shown.length === 0 ? (
              <Subtle>No open incident{lens !== "ALL" ? ` in the ${lens} lens` : ""}. The Incident Commander opens one when Dynatrace raises a problem.</Subtle>
            ) : (
              <Grid gridTemplateColumns="repeat(auto-fill, minmax(320px, 1fr))" gap={12}>
                {shown.map((i) => (
                  <IncidentCard key={i.id} inc={i} onOpen={() => navigate(`/incidents/${i.id}`)} />
                ))}
              </Grid>
            )}
          </Panel>
          <Panel title="Agents' activity" question="What did the agents just do?">
            <Flex flexDirection="column" gap={12}>
              {feed.map((e) => (
                <Flex key={e.id} gap={8} alignItems="flex-start">
                  <Text textStyle="small" style={{ color: Colors.Text.Neutral.Subdued, minWidth: 56, fontVariantNumeric: "tabular-nums" }}>
                    {ago(e.at)}
                  </Text>
                  <Flex flexDirection="column" gap={2} style={{ minWidth: 0 }}>
                    <Flex gap={6} alignItems="center">
                      <Text textStyle="small">
                        <Strong>{agentName(e.actor)}</Strong>
                      </Text>
                      {e.level && <LevelChip level={e.level} />}
                    </Flex>
                    <Text textStyle="small">{e.text}</Text>
                  </Flex>
                </Flex>
              ))}
              {feed.length === 0 && <Subtle>No activity recorded yet.</Subtle>}
            </Flex>
          </Panel>
        </Grid>

        <Grid gridTemplateColumns="minmax(0, 1fr) minmax(0, 1fr)" gap={16}>
          <Panel title="Problems opened by Dynatrace" question="Is the signal rising? Problems opened per 10 minutes, last 6 hours.">
            <TimeseriesChart loading={tLoading} height={220} variant="bar">
              {series.map((s) => (
                <TimeseriesChart.Bar key={s.name as string} data={s} />
              ))}
              <TimeseriesChart.Legend />
            </TimeseriesChart>
          </Panel>
          <Panel title={`Active problems (${problems.length})`} question="Which Dynatrace problems are open? Duplicates excluded.">
            {pError ? (
              <Subtle>Could not read problems: {pError}</Subtle>
            ) : (
              <DataTable data={problems.slice(0, 50)} columns={problemColumns} rowId={(r) => r.id} loading={pLoading} fullWidth sortable variant={{ rowDensity: "condensed" }} style={{ maxHeight: 260 }}>
                <DataTable.EmptyState>No active problem.</DataTable.EmptyState>
              </DataTable>
            )}
          </Panel>
        </Grid>
      </Flex>
    </PageLayout.Content>
  );
};
