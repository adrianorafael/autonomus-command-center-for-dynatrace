/**
 * Observability coverage — "Where are we blind, and what would fix it?"
 * Focal point: the entity × capability matrix, where gaps are the only cells with a red outline.
 * Each cell has a symbol as well as a colour. Recommendations are L1: the Coverage Agent proposes,
 * people enable monitoring.
 */
import React from "react";
import { PageLayout, Flex, Grid } from "@dynatrace/strato-components/layouts";
import { useAcc } from "../data/AccContext";
import { AiText, Panel, Subtle } from "../components/ui";
import { useCoverageMatrix } from "../data/coverage-matrix";
import { CoverageHeader, CoverageMatrixView, LensCoverage, Recommendations } from "../components/coverage/CoverageParts";

export const CoveragePage = () => {
  const { coverage, loading, offline } = useAcc();
  const demo = offline || coverage?.source === "demo";
  const { matrix, loading: mLoading, error } = useCoverageMatrix(demo);
  return (
    <PageLayout.Content>
      <Flex flexDirection="column" padding={24} gap={16}>
        <CoverageHeader coverage={coverage} matrix={matrix} loading={loading} />
        <Grid gridTemplateColumns="minmax(0, 2.3fr) minmax(300px, 1fr)" gap={16} style={{ alignItems: "start" }}>
          <Flex flexDirection="column" gap={16} style={{ minWidth: 0 }}>
            <CoverageMatrixView matrix={matrix} loading={mLoading} error={error} />
            <Grid gridTemplateColumns="repeat(auto-fit, minmax(280px, 1fr))" gap={16}>
              {coverage?.summary ? (
                <Panel title="What the gaps mean" question="The Coverage Agent's reading of this scan.">
                  <AiText label="Coverage Agent · Dynatrace Intelligence" text={coverage.summary} />
                </Panel>
              ) : (
                <Panel title="What the gaps mean" question="The Coverage Agent's workflow writes its reading of each scan here.">
                  <Subtle>No narrative yet for this scan.</Subtle>
                </Panel>
              )}
              <LensCoverage matrix={matrix} />
            </Grid>
          </Flex>
          <Recommendations items={coverage?.items ?? []} />
        </Grid>
      </Flex>
    </PageLayout.Content>
  );
};
