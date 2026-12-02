/**
 * Budget remaining over time for one SLO, with the linear exhaustion projection, the SLO Agent's freeze
 * threshold and ACC incidents as markers. Strato TimeseriesChart only: area for the measured history,
 * a line in the critical colour for the projection (Strato lines have no dash style).
 */
import React, { useMemo } from "react";
import { TimeseriesAnnotations, TimeseriesChart, type Timeseries } from "@dynatrace/strato-components/charts";
import Colors from "@dynatrace/strato-design-tokens/colors";
import type { Incident } from "../../core/model";
import type { BudgetHistory, Projection } from "../../data/slo-budget";

/** riskOf() in core/slo.ts calls an SLO at risk below 25 % budget, which is when the agent proposes a freeze. */
export const FREEZE_THRESHOLD = 25;

const HOUR = 3_600_000;

export const BudgetChart = ({
  history,
  projection,
  remainingNow,
  incidents,
  height = 300,
}: {
  history: BudgetHistory;
  projection: Projection;
  remainingNow?: number;
  incidents: Incident[];
  height?: number;
}) => {
  const { area, line, start } = useMemo(() => {
    const pts = history.points;
    // Windows without data are left out (the SLO API answers ERROR); points are instants at each window end.
    const area: Timeseries | undefined = pts.length
      ? { name: "Budget left", unit: "percent", datapoints: pts.map((p) => ({ start: p.at, value: p.remaining })) }
      : undefined;
    const last = pts[pts.length - 1];
    const from = last ?? (remainingNow !== undefined ? { at: new Date(), remaining: remainingNow } : undefined);
    let line: Timeseries | undefined;
    if (from && projection.hoursLeft !== undefined && from.remaining > 0) {
      // Never draw further ahead than one window: the history must stay readable.
      const ahead = Math.min(projection.hoursLeft, history.windowHours);
      const endValue = Math.max(0, from.remaining * (1 - ahead / projection.hoursLeft));
      line = {
        name: "Projection",
        unit: "percent",
        datapoints: [
          { start: from.at, value: from.remaining },
          { start: new Date(from.at.getTime() + ahead * HOUR), value: Math.round(endValue * 10) / 10 },
        ],
      };
    }
    return { area, line, start: pts[0]?.at };
  }, [history, projection.hoursLeft, remainingNow]);

  const markers = start ? incidents.filter((i) => new Date(i.declaredAt) >= start) : [];

  return (
    <TimeseriesChart height={height} loading={history.loading} gapPolicy="connect">
      {area && <TimeseriesChart.Area data={area} color={Colors.Charts.Categorical.Color01.Default} />}
      {line && <TimeseriesChart.Line data={line} color={Colors.Charts.Threshold.Bad.Default} />}
      <TimeseriesChart.ThresholdIndicator data={{ value: FREEZE_THRESHOLD }} color={Colors.Charts.Threshold.Warning.Default} label={`At risk below ${FREEZE_THRESHOLD}% (SLO Agent proposes a freeze)`} />
      <TimeseriesChart.YAxis min={0} max={100} label="Budget left" />
      {markers.length > 0 && (
        <TimeseriesChart.Annotations>
          <TimeseriesAnnotations.Track label="ACC incidents" color={Colors.Charts.Threshold.Bad.Default} symbol="▼">
            {markers.map((i) => (
              <TimeseriesAnnotations.Marker key={i.id} start={new Date(i.declaredAt)} title={`${i.id} · ${i.severity}`} description={i.title} />
            ))}
          </TimeseriesAnnotations.Track>
        </TimeseriesChart.Annotations>
      )}
      <TimeseriesChart.Legend position="bottom" />
      <TimeseriesChart.EmptyState>No evaluation of this SLO returned data in the window.</TimeseriesChart.EmptyState>
    </TimeseriesChart>
  );
};
