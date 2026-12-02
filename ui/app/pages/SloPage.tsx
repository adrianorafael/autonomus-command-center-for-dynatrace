/**
 * SLO & error budget — "Which promises are we about to break, and should deployments stop?"
 * Ranking first (pre-attentive: longest bar = worst burn), then the full table, then the agent's explanation.
 * A freeze is never automatic: the SLO Agent proposes it and only the application owner approves (L2).
 */
import React from "react";
import { useNavigate } from "react-router-dom";
import { PageLayout, Flex, Grid } from "@dynatrace/strato-components/layouts";
import { Text } from "@dynatrace/strato-components/typography";
import { CategoricalBarChart, MeterBarChart } from "@dynatrace/strato-components/charts";
import { DataTable, type DataTableColumnDef } from "@dynatrace/strato-components/tables";
import { Chip } from "@dynatrace/strato-components/content";
import { Button } from "@dynatrace/strato-components/buttons";
import Colors from "@dynatrace/strato-design-tokens/colors";
import { useAcc } from "../data/AccContext";
import { Kpi, PageTitle, Panel, Subtle, AiMark } from "../components/ui";
import { ago } from "../components/format";
import { riskOf, type SloRisk } from "../core/slo";
import type { SloStatus } from "../core/model";

const RISK: Record<SloRisk, { color: "success" | "warning" | "critical" | "neutral"; text: string }> = {
  healthy: { color: "success", text: "Healthy" },
  watch: { color: "warning", text: "Watch" },
  "at-risk": { color: "critical", text: "At risk" },
  exhausted: { color: "critical", text: "Exhausted" },
  unknown: { color: "neutral", text: "Unknown" },
};

const columns: DataTableColumnDef<SloStatus>[] = [
  { id: "name", header: "SLO", accessor: "name", width: "content" },
  { id: "risk", header: "Risk", accessor: (s: SloStatus) => riskOf(s), width: 110, cell: ({ rowData }) => <Chip size="condensed" color={RISK[riskOf(rowData)].color}>{RISK[riskOf(rowData)].text}</Chip> },
  { id: "value", header: "Compliance", accessor: (s: SloStatus) => s.value ?? -1, width: 120, cell: ({ rowData }) => <Text>{rowData.value !== undefined ? `${rowData.value}% / ${rowData.target}%` : "—"}</Text> },
  {
    id: "budget",
    header: "Error budget left",
    accessor: (s: SloStatus) => s.budgetRemainingPct ?? -1,
    width: 220,
    cell: ({ rowData }) =>
      rowData.budgetRemainingPct === undefined ? (
        <Text>—</Text>
      ) : (
        <MeterBarChart value={rowData.budgetRemainingPct} min={0} max={100} unit="percent">
          <MeterBarChart.ColorRule comparator="less-than" matchValue={25} color={Colors.Charts.Threshold.Bad.Default} />
          <MeterBarChart.ColorRule comparator="greater-or-equal" matchValue={25} color={Colors.Charts.Threshold.Good.Default} />
        </MeterBarChart>
      ),
  },
  { id: "burn", header: "Burn rate", accessor: (s: SloStatus) => s.burnRate ?? -1, width: 100, cell: ({ rowData }) => <Text style={{ color: (rowData.burnRate ?? 0) >= 1 ? Colors.Text.Critical.Default : undefined }}>{rowData.burnRate !== undefined ? `${rowData.burnRate}×` : "—"}</Text> },
  { id: "freeze", header: "Deploy freeze", accessor: (s: SloStatus) => s.freeze ?? "none", width: 130, cell: ({ rowData }) => <Chip size="condensed" color={rowData.freeze === "active" ? "critical" : rowData.freeze === "proposed" ? "warning" : "neutral"}>{rowData.freeze ?? "none"}</Chip> },
  { id: "owner", header: "Owner", accessor: (s: SloStatus) => s.owner ?? "—", width: 160 },
];

export const SloPage = () => {
  const { slo, loading, approvals } = useAcc();
  const navigate = useNavigate();
  const slos = slo?.slos ?? [];
  const ranking = [...slos].filter((s) => s.burnRate !== undefined).sort((a, b) => (b.burnRate ?? 0) - (a.burnRate ?? 0)).slice(0, 8).map((s) => ({ category: s.name, value: s.burnRate ?? 0 }));
  const freezeAsks = approvals.filter((a) => a.status === "pending" && a.request.action === "freeze-deployments");
  return (
    <PageLayout.Content>
      <Flex flexDirection="column" padding={24} gap={16}>
        <PageTitle
          title="SLOs and error budgets"
          subtitle={slo ? `Evaluated by the SLO Agent ${ago(slo.evaluatedAt)} from the ${slo.source === "demo" ? "demonstration scenario" : "SLO API"}.` : "The SLO Agent has not evaluated yet. Install its workflow, or load the demonstration scenario."}
          actions={freezeAsks.length > 0 && <Button color="warning" variant="emphasized" onClick={() => navigate("/approvals")}>{`${freezeAsks.length} freeze ${freezeAsks.length === 1 ? "request waits" : "requests wait"} for the owner`}</Button>}
        />
        <Grid gridTemplateColumns="repeat(4, minmax(0, 1fr))" gap={12}>
          <Kpi label="SLOs evaluated" value={slos.length} />
          <Kpi label="At risk or exhausted" value={slos.filter((s) => ["at-risk", "exhausted"].includes(riskOf(s))).length} tone="critical" />
          <Kpi label="Burning faster than allowed" value={slos.filter((s) => (s.burnRate ?? 0) > 1).length} tone="warning" hint="burn rate above 1×" />
          <Kpi label="Active freezes" value={slos.filter((s) => s.freeze === "active").length} hint="lifted by the agent when the exit criterion is met" />
        </Grid>
        <Grid gridTemplateColumns="minmax(0, 1fr) minmax(0, 1fr)" gap={16}>
          <Panel title="Burn ranking" question="Which SLO spends its budget fastest? 1× spends exactly the budget over the window.">
            {ranking.length ? <CategoricalBarChart data={ranking} layout="horizontal" height={260} loading={loading}>
                <CategoricalBarChart.Legend hidden />
              </CategoricalBarChart> : <Subtle>No evaluated SLO.</Subtle>}
          </Panel>
          <Panel title="SLO Agent explanation" question="Why are these at risk, and what does the agent propose?">
            {slo?.summary ? (
              <Text>
                <AiMark>Dynatrace Intelligence:</AiMark> {slo.summary}
              </Text>
            ) : (
              <Flex flexDirection="column" gap={8}>
                {slos
                  .filter((s) => ["at-risk", "exhausted", "watch"].includes(riskOf(s)))
                  .map((s) => (
                    <Text key={s.id} textStyle="small">
                      <AiMark>{s.name}:</AiMark> {s.budgetRemainingPct}% of the budget left at {s.burnRate}× burn.{" "}
                      {s.freeze === "proposed" ? "Freeze proposed to the owner." : s.freeze === "active" ? "Freeze active until the budget recovers." : "Watching."}
                    </Text>
                  ))}
                <Subtle>The workflow's prompt-generative-ai step writes a narrative explanation here after each evaluation.</Subtle>
              </Flex>
            )}
          </Panel>
        </Grid>
        <Panel title="All SLOs" question="Compliance, budget and freeze state per objective.">
          <DataTable data={slos} columns={columns} rowId={(r) => r.id} loading={loading} fullWidth sortable>
            <DataTable.EmptyState>No SLO evaluated.</DataTable.EmptyState>
          </DataTable>
        </Panel>
      </Flex>
    </PageLayout.Content>
  );
};
