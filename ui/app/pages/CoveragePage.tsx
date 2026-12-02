/**
 * Observability coverage — "Where are we blind, and what would fix it?"
 * The gauge answers "how much", the list answers "where" and "what next". Recommendations are L1:
 * the Coverage Agent proposes, people enable monitoring.
 */
import React from "react";
import { PageLayout, Flex, Grid, Surface } from "@dynatrace/strato-components/layouts";
import { Text, Strong } from "@dynatrace/strato-components/typography";
import { GaugeChart, CategoricalBarChart } from "@dynatrace/strato-components/charts";
import { Chip } from "@dynatrace/strato-components/content";
import { CheckmarkIcon, WarningIcon } from "@dynatrace/strato-icons";
import Colors from "@dynatrace/strato-design-tokens/colors";
import { useAcc } from "../data/AccContext";
import { LevelChip, PageTitle, Panel, Subtle, AiMark } from "../components/ui";
import { ago } from "../components/format";

const LABEL: Record<string, string> = { HOST: "Hosts", PROCESS: "Processes", SERVICE: "Services", FRONTEND: "Frontends", K8S_CLUSTER: "K8s clusters", SYNTHETIC_LOCATION: "Synthetic locations", CREDENTIAL_VAULT_ENTRY: "Vault entries", slos: "SLOs", bizeventProviders: "Bizevent providers" };

export const CoveragePage = () => {
  const { coverage, loading } = useAcc();
  const items = coverage?.items ?? [];
  const counts = Object.entries(coverage?.counts ?? {}).map(([k, v]) => ({ category: LABEL[k] ?? k, value: v }));
  return (
    <PageLayout.Content>
      <Flex flexDirection="column" padding={24} gap={16}>
        <PageTitle
          title="Observability coverage"
          subtitle={coverage ? `Scanned by the Coverage Agent ${ago(coverage.evaluatedAt)} (${coverage.source === "demo" ? "demonstration scenario" : "Smartscape, business events and SLOs"}).` : "Not scanned yet. Install the Coverage Agent workflow, or load the demonstration scenario."}
        />
        <Grid gridTemplateColumns="minmax(260px, 1fr) minmax(0, 2fr)" gap={16}>
          <Panel title="Coverage score" question="Share of the checks that pass.">
            <GaugeChart value={coverage?.score ?? 0} min={0} max={100} unit="percent" height={200} loading={loading}>
              <GaugeChart.Label>covered</GaugeChart.Label>
            </GaugeChart>
            {coverage?.summary && (
              <Text textStyle="small">
                <AiMark>Coverage Agent:</AiMark> {coverage.summary}
              </Text>
            )}
          </Panel>
          <Panel title="What Dynatrace sees" question="Monitored entities and signals behind the score.">
            {counts.length ? <CategoricalBarChart data={counts} layout="horizontal" height={260}>
                <CategoricalBarChart.Legend hidden />
              </CategoricalBarChart> : <Subtle>No counts yet.</Subtle>}
          </Panel>
        </Grid>
        <Panel title="Checks and recommendations" question="Each gap comes with the change that closes it.">
          <Grid gridTemplateColumns="repeat(auto-fill, minmax(340px, 1fr))" gap={12}>
            {items.map((i) => (
              <Surface key={i.scope} style={{ padding: 14, display: "flex", flexDirection: "column", gap: 6, borderLeft: `4px solid ${i.covered ? Colors.Border.Success.Accent : Colors.Border.Warning.Accent}` }}>
                <Flex justifyContent="space-between" alignItems="center">
                  <Flex gap={6} alignItems="center">
                    {i.covered ? <CheckmarkIcon style={{ color: Colors.Icon.Success.Default }} /> : <WarningIcon style={{ color: Colors.Icon.Warning.Default }} />}
                    <Strong>{i.scope}</Strong>
                  </Flex>
                  <Chip size="condensed" color={i.covered ? "success" : "warning"}>{i.covered ? "covered" : "gap"}</Chip>
                </Flex>
                {i.gap && <Text textStyle="small">{i.gap}</Text>}
                {i.recommendation && (
                  <Flex gap={6} alignItems="flex-start">
                    <span style={{ flexShrink: 0 }}>
                      <LevelChip level={i.level} />
                    </span>
                    <Text textStyle="small">
                      <AiMark>Recommends:</AiMark> {i.recommendation}
                    </Text>
                  </Flex>
                )}
              </Surface>
            ))}
          </Grid>
          {items.length === 0 && <Subtle>No check yet.</Subtle>}
        </Panel>
      </Flex>
    </PageLayout.Content>
  );
};
