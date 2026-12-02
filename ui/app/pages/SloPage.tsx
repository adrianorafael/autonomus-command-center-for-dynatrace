/**
 * SLO & error budget — "When does the budget run out, and should deployments stop?"
 * Focal point: the selected SLO's budget over time with the exhaustion projection and a big number.
 * Three questions, three forms: time series (how is it changing), ordered bars (who consumed most),
 * table (freeze state). A freeze is never automatic: the SLO Agent proposes it, the owner approves (L2).
 */
import React, { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { PageLayout, Flex, Grid, Surface } from "@dynatrace/strato-components/layouts";
import { Text, Strong } from "@dynatrace/strato-components/typography";
import { DataTable } from "@dynatrace/strato-components/tables";
import { Button } from "@dynatrace/strato-components/buttons";
import { Select } from "@dynatrace/strato-components/forms";
import { BlockIcon } from "@dynatrace/strato-icons";
import Colors from "@dynatrace/strato-design-tokens/colors";
import { useAcc } from "../data/AccContext";
import { AiText, PageTitle, Panel, Subtle, AiMark } from "../components/ui";
import { ago, dateTime } from "../components/format";
import { riskOf } from "../core/slo";
import type { SloStatus } from "../core/model";
import { formatHours, projectExhaustion, useSloBudgetHistory } from "../data/slo-budget";
import { BudgetChart, FREEZE_THRESHOLD } from "../components/slo/BudgetChart";
import { BudgetRanking, BurnChips, SloKpiStrip, buildFreezeRows, freezeColumns } from "../components/slo/SloParts";

const RISK_ORDER = { exhausted: 0, "at-risk": 1, watch: 2, healthy: 3, unknown: 4 } as const;

/** Worst first: exhausted, at risk, watch …; ties by least budget left. */
const worstFirst = (a: SloStatus, b: SloStatus) => RISK_ORDER[riskOf(a)] - RISK_ORDER[riskOf(b)] || (a.budgetRemainingPct ?? 101) - (b.budgetRemainingPct ?? 101);

const budgetTone = (v: number | undefined) => (v === undefined ? Colors.Text.Neutral.Default : v < FREEZE_THRESHOLD ? Colors.Text.Critical.Default : v < 50 ? Colors.Text.Warning.Default : Colors.Text.Success.Default);

const Eyebrow = ({ children }: { children: React.ReactNode }) => (
  <Text textStyle="small" style={{ textTransform: "uppercase", letterSpacing: "0.08em", color: Colors.Text.Neutral.Subdued, fontWeight: 600 }}>
    {children}
  </Text>
);

export const SloPage = () => {
  const { slo, loading, approvals, incidents, offline } = useAcc();
  const navigate = useNavigate();
  const slos = useMemo(() => [...(slo?.slos ?? [])].sort(worstFirst), [slo]);
  const [selectedId, setSelectedId] = useState<string | undefined>();
  useEffect(() => {
    if (!slos.length) return;
    if (!selectedId || !slos.some((s) => s.id === selectedId)) setSelectedId(slos[0].id);
  }, [slos, selectedId]);
  const selected = slos.find((s) => s.id === selectedId);
  const live = !offline && slo?.source === "slo-api";
  const history = useSloBudgetHistory(selected, live);
  const remaining = selected?.budgetRemainingPct;
  const projection = projectExhaustion(remaining, history, selected?.burnRate);
  const { rows: freezeRows, unmatched } = useMemo(() => buildFreezeRows(slos, approvals), [slos, approvals]);
  const proposal = selected ? approvals.find((a) => a.status === "pending" && a.request.action === "freeze-deployments" && (a.request.target === selected.name || a.request.target === selected.id)) : undefined;
  const freezeAsks = approvals.filter((a) => a.status === "pending" && a.request.action === "freeze-deployments");
  const windowStart = history.points[0]?.at;
  const incidentsInWindow = windowStart ? incidents.filter((i) => new Date(i.declaredAt) >= windowStart).length : undefined;

  return (
    <PageLayout.Content>
      <Flex flexDirection="column" padding={24} gap={16}>
        <PageTitle
          title="SLOs and error budgets"
          subtitle={slo ? `Evaluated by the SLO Agent ${ago(slo.evaluatedAt)} from the ${slo.source === "demo" ? "demonstration scenario" : "SLO API"}.` : "The SLO Agent has not evaluated yet. Install its workflow, or load the demonstration scenario."}
          actions={freezeAsks.length > 0 && <Button color="warning" variant="emphasized" onClick={() => navigate("/approvals")}>{`${freezeAsks.length} freeze ${freezeAsks.length === 1 ? "request waits" : "requests wait"} for the owner`}</Button>}
        />

        <SloKpiStrip slos={slos} />

        <Grid gridTemplateColumns="minmax(0, 2.2fr) minmax(300px, 1fr)" gap={16} style={{ alignItems: "start" }}>
          {/* Focal point: budget over time for the selected SLO */}
          <Surface style={{ padding: 16, display: "flex", flexDirection: "column", gap: 12, minWidth: 0 }}>
            {!selected ? (
              <Subtle>No SLO evaluated.</Subtle>
            ) : (
              <>
                <Flex justifyContent="space-between" alignItems="center" gap={12} flexWrap="wrap">
                  <Flex alignItems="center" gap={12} flexWrap="wrap" style={{ minWidth: 0 }}>
                    <div style={{ minWidth: 240, maxWidth: 360 }}>
                      <Select value={selected.id} onChange={(v) => v && setSelectedId(String(v))} aria-label="SLO">
                        <Select.Content>
                          {slos.map((s) => (
                            <Select.Option key={s.id} value={s.id}>
                              {s.name}
                            </Select.Option>
                          ))}
                        </Select.Content>
                      </Select>
                    </div>
                    <Subtle>
                      {[`Target ${selected.target}%`, history.windowLabel || undefined, incidentsInWindow !== undefined ? `${incidentsInWindow} ACC incident${incidentsInWindow === 1 ? "" : "s"} in the window` : undefined]
                        .filter(Boolean)
                        .join(" · ")}
                    </Subtle>
                  </Flex>
                  <BurnChips burns={history.burns} loading={history.loading} />
                </Flex>

                <Flex justifyContent="space-between" alignItems="flex-start" gap={16} flexWrap="wrap">
                  <Flex gap={24} alignItems="flex-start" flexWrap="wrap" style={{ paddingTop: 12 }}>
                    <Flex flexDirection="column" gap={4}>
                      <Eyebrow>Budget left</Eyebrow>
                      <Text style={{ fontSize: 52, lineHeight: "56px", fontWeight: 600, fontVariantNumeric: "tabular-nums", color: budgetTone(remaining) }}>{remaining === undefined ? "—" : `${Math.round(remaining)}%`}</Text>
                    </Flex>
                    <Flex flexDirection="column" gap={4}>
                      <Eyebrow>Runs out in</Eyebrow>
                      <Text style={{ fontSize: 32, lineHeight: "56px", fontWeight: 600, fontVariantNumeric: "tabular-nums", color: projection.exhausted ? Colors.Text.Critical.Default : Colors.Text.Neutral.Default }}>
                        {projection.exhausted ? "Exhausted" : projection.hoursLeft !== undefined ? formatHours(projection.hoursLeft) : "Not on course"}
                      </Text>
                      <Subtle>
                        {projection.exhausted
                          ? "The objective is already missed for this window."
                          : projection.hoursLeft !== undefined
                            ? `${dateTime(new Date(Date.now() + projection.hoursLeft * 3_600_000).toISOString())} · linear projection at ${projection.basis} (${projection.burn}×)`
                            : projection.burn !== undefined
                              ? `At ${projection.basis} (${projection.burn}×) the budget lasts the window.`
                              : "No burn rate to project from."}
                      </Subtle>
                    </Flex>
                  </Flex>
                  {(proposal || selected.freeze === "proposed" || selected.freeze === "active") && (
                    <div
                      style={{
                        maxWidth: 380,
                        padding: 12,
                        display: "flex",
                        flexDirection: "column",
                        gap: 4,
                        borderRadius: 8,
                        border: `1px solid ${selected.freeze === "active" ? Colors.Border.Critical.Default : Colors.Border.Warning.Default}`,
                        background: selected.freeze === "active" ? Colors.Background.Container.Critical.Default : Colors.Background.Container.Warning.Default,
                      }}
                    >
                      <Flex alignItems="center" gap={8}>
                        <BlockIcon size="small" />
                        <Eyebrow>{selected.freeze === "active" ? "Deployment freeze active" : "SLO Agent proposal · L2"}</Eyebrow>
                      </Flex>
                      <Text textStyle="small">
                        {proposal
                          ? `${proposal.request.reason} Waiting for ${proposal.approverRole}.`
                          : selected.freeze === "active"
                            ? "Deployments are frozen for this SLO until the freeze is lifted."
                            : `Freeze deployments until the budget recovers. Waiting for ${selected.owner ?? "the application owner"}.`}
                      </Text>
                      {proposal && (
                        <Button size="condensed" variant="accent" color="warning" onClick={() => navigate("/approvals")} style={{ marginTop: 4, alignSelf: "flex-start" }}>
                          Open in Approvals
                        </Button>
                      )}
                    </div>
                  )}
                </Flex>

                <BudgetChart history={history} projection={projection} remainingNow={remaining} incidents={incidents} />
                <Subtle>
                  {history.source === "demo"
                    ? "Demonstration series: the scenario only records today's budget and burn rate, so the path from a full budget is illustrative. The projection uses the real snapshot values."
                    : history.error
                      ? `Budget history unavailable: ${history.error}`
                      : `Each point is the SLO evaluated over its ${history.windowLabel || "window"} ending at that time (SLO API). Windows without data are left out.${history.windowAssumed ? " The window length could not be read from the SLO definition; 7 days assumed." : ""} The projection ignores errors leaving the window, so it is the pessimistic case.`}
                </Subtle>
              </>
            )}
          </Surface>

          <BudgetRanking slos={slos} selectedId={selectedId} onSelect={setSelectedId} />
        </Grid>

        <Panel
          title="Deployment freezes"
          icon={<BlockIcon />}
          question="A freeze starts only with the application owner's approval; the SLO Agent lifts it when the exit criterion is met."
        >
          <DataTable data={freezeRows} columns={freezeColumns} rowId={(r) => r.id} loading={loading} fullWidth>
            <DataTable.EmptyState>No freeze proposed, active or being watched.</DataTable.EmptyState>
          </DataTable>
          {unmatched > 0 && <Subtle>{`${unmatched} pending freeze request${unmatched === 1 ? " targets" : "s target"} no SLO by name; decide ${unmatched === 1 ? "it" : "them"} in Approvals.`}</Subtle>}
        </Panel>

        {slo?.summary ? (
          <Panel title="SLO Agent explanation" question="Why these SLOs are at risk, in the agent's words.">
            <AiText label="SLO Agent · Dynatrace Intelligence" text={slo.summary} />
          </Panel>
        ) : (
          slos.some((s) => ["at-risk", "exhausted"].includes(riskOf(s))) && (
            <Panel title="SLO Agent notes" question="The workflow's prompt-generative-ai step writes a narrative here after each evaluation.">
              <Flex flexDirection="column" gap={8}>
                {slos
                  .filter((s) => ["at-risk", "exhausted"].includes(riskOf(s)))
                  .map((s) => (
                    <Text key={s.id} textStyle="small">
                      <AiMark>{s.name}:</AiMark> <Strong>{s.budgetRemainingPct}%</Strong> of the budget left at {s.burnRate}× burn.{" "}
                      {s.freeze === "proposed" ? "Freeze proposed to the owner." : s.freeze === "active" ? "Freeze active until the budget recovers." : "Watching."}
                    </Text>
                  ))}
              </Flex>
            </Panel>
          )
        )}
      </Flex>
    </PageLayout.Content>
  );
};
