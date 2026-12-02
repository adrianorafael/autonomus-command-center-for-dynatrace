/**
 * Building blocks of the SLO screen: KPI strip, burn chips, the budget ranking and the freeze table.
 * Every number comes from the SLO snapshot (SLO Agent) or the approvals store; nothing is estimated here.
 */
import React from "react";
import { Flex, Grid, Surface } from "@dynatrace/strato-components/layouts";
import { Heading, Strong, Text } from "@dynatrace/strato-components/typography";
import {
  Avatar,
  Chip,
  ProgressBar,
} from "@dynatrace/strato-components/content";
import { DataTable, type DataTableColumnDef } from "@dynatrace/strato-components/tables";
import { Tooltip } from "@dynatrace/strato-components/overlays";
import {
  BlockIcon,
  CheckmarkIcon,
  ServiceLevelObjectivesIcon,
  ToplistIcon,
  WarningIcon,
  LineChartIcon,
} from "@dynatrace/strato-icons";
import Colors from "@dynatrace/strato-design-tokens/colors";
import type { Approval, SloStatus } from "../../core/model";
import { riskOf } from "../../core/slo";
import { ago, clock } from "../format";
import { FREEZE_THRESHOLD } from "./BudgetChart";

type Tone = "neutral" | "primary" | "success" | "warning" | "critical";

const toneText = (t: Tone) =>
  t === "critical"
    ? Colors.Text.Critical.Default
    : t === "warning"
      ? Colors.Text.Warning.Default
      : t === "success"
        ? Colors.Text.Success.Default
        : Colors.Text.Neutral.Default;

export const consumedOf = (s: SloStatus) =>
  s.budgetRemainingPct === undefined
    ? undefined
    : Math.round((100 - s.budgetRemainingPct) * 10) / 10;

/** Consumed share → colour: the more of the budget is gone, the hotter the bar. */
export const consumedTone = (consumed: number): Tone =>
  consumed >= 100 - FREEZE_THRESHOLD
    ? "critical"
    : consumed >= 50
      ? "warning"
      : "success";

export const burnTone = (b: number | undefined): Tone =>
  b === undefined
    ? "neutral"
    : b >= 2
      ? "critical"
      : b >= 1
        ? "warning"
        : "neutral";

export const fmtBurn = (b: number | undefined) =>
  b === undefined
    ? "—"
    : `${b >= 10 ? Math.round(b) : Math.round(b * 10) / 10}×`;

/* ---------- KPI strip ---------- */

const KpiCard = ({
  icon,
  label,
  children,
}: {
  icon: React.ReactNode;
  label: string;
  children: React.ReactNode;
}) => (
  <Surface
    style={{
      padding: 16,
      display: "flex",
      flexDirection: "column",
      gap: 8,
      minWidth: 0,
    }}
  >
    <Flex
      alignItems="center"
      gap={8}
      style={{ color: Colors.Text.Neutral.Subdued }}
    >
      {icon}
      <Text textStyle="small">{label}</Text>
    </Flex>
    {children}
  </Surface>
);

const Big = ({
  children,
  tone = "neutral",
}: {
  children: React.ReactNode;
  tone?: Tone;
}) => (
  <Text
    style={{
      fontSize: 30,
      lineHeight: "36px",
      fontWeight: 600,
      fontVariantNumeric: "tabular-nums",
      color: toneText(tone),
    }}
  >
    {children}
  </Text>
);

export const SloKpiStrip = ({ slos }: { slos: SloStatus[] }) => {
  const evaluated = slos.filter((s) => s.value !== undefined);
  const met = evaluated.filter((s) => (s.value ?? 0) >= s.target).length;
  const budgets = slos
    .map((s) => s.budgetRemainingPct)
    .filter((v): v is number => v !== undefined);
  const avg = budgets.length
    ? Math.round(budgets.reduce((a, b) => a + b, 0) / budgets.length)
    : undefined;
  const fast = slos
    .filter((s) => (s.burnRate ?? 0) >= 2)
    .sort((a, b) => (b.burnRate ?? 0) - (a.burnRate ?? 0));
  const active = slos.filter((s) => s.freeze === "active").length;
  const proposed = slos.filter((s) => s.freeze === "proposed").length;
  return (
    <Grid gridTemplateColumns="repeat(auto-fit, minmax(240px, 1fr))" gap={12}>
      <KpiCard
        icon={<ServiceLevelObjectivesIcon size="small" />}
        label="SLOs meeting target"
      >
        <Flex alignItems="baseline" gap={8}>
          <Big tone={met < evaluated.length ? "warning" : "success"}>{met}</Big>
          <Text
            style={{ color: Colors.Text.Neutral.Subdued }}
          >{`of ${evaluated.length} evaluated`}</Text>
        </Flex>
      </KpiCard>
      <KpiCard
        icon={<LineChartIcon size="small" />}
        label="Average error budget left"
      >
        <Flex alignItems="center" gap={12}>
          <Big
            tone={
              avg === undefined
                ? "neutral"
                : avg < FREEZE_THRESHOLD
                  ? "critical"
                  : avg < 50
                    ? "warning"
                    : "neutral"
            }
          >
            {avg === undefined ? "—" : `${avg}%`}
          </Big>
          {avg !== undefined && (
            <div style={{ flex: 1, minWidth: 60 }}>
              <ProgressBar
                value={avg}
                max={100}
                density="condensed"
                color={
                  avg < FREEZE_THRESHOLD
                    ? "critical"
                    : avg < 50
                      ? "warning"
                      : "success"
                }
                aria-label={`${avg}% of the error budget left on average`}
              />
            </div>
          )}
        </Flex>
      </KpiCard>
      <KpiCard
        icon={<WarningIcon size="small" />}
        label="Burning fast (2× or more)"
      >
        <Flex alignItems="baseline" gap={8} style={{ minWidth: 0 }}>
          <Big tone={fast.length ? "critical" : "neutral"}>{fast.length}</Big>
          <Text
            textStyle="small"
            style={{
              color: Colors.Text.Neutral.Subdued,
              overflow: "hidden",
              textOverflow: "ellipsis",
              whiteSpace: "nowrap",
            }}
          >
            {fast.map((s) => s.name).join(" · ")}
          </Text>
        </Flex>
      </KpiCard>
      <KpiCard icon={<BlockIcon size="small" />} label="Deployment freezes">
        <Flex alignItems="center" gap={8} flexWrap="wrap">
          <Flex alignItems="baseline" gap={8}>
            <Big tone={active ? "critical" : "neutral"}>{active}</Big>
            <Text style={{ color: Colors.Text.Neutral.Subdued }}>active</Text>
          </Flex>
          {proposed > 0 && (
            <Chip size="condensed" color="warning">
              {`${proposed} proposed, awaiting approval`}
            </Chip>
          )}
        </Flex>
      </KpiCard>
    </Grid>
  );
};

/* ---------- Burn chips ---------- */

export const BurnChips = ({
  burns,
  loading,
}: {
  burns: { label: string; burn?: number }[];
  loading?: boolean;
}) => (
  <Flex alignItems="center" gap={8} flexWrap="wrap">
    <Text textStyle="small" style={{ color: Colors.Text.Neutral.Subdued }}>
      Burn rate
    </Text>
    {loading && <Chip size="condensed">evaluating…</Chip>}
    {!loading && burns.length === 0 && <Chip size="condensed">—</Chip>}
    {!loading &&
      burns.map((b) => (
        <Tooltip
          key={b.label}
          text={
            b.burn === undefined
              ? `No data in the last ${b.label}`
              : `Errors in the last ${b.label === "window" ? "window" : b.label} spend the budget ${fmtBurn(b.burn)} as fast as an even spend`
          }
        >
          <Chip
            size="condensed"
            color={burnTone(b.burn)}
            variant={burnTone(b.burn) === "neutral" ? undefined : "emphasized"}
          >
            {`${b.label} · ${fmtBurn(b.burn)}`}
          </Chip>
        </Tooltip>
      ))}
  </Flex>
);

/* ---------- Ranking ---------- */

const FreezeChip = ({ freeze }: { freeze?: SloStatus["freeze"] }) =>
  freeze === "active" ? (
    <Chip size="condensed" color="critical">
      <Chip.Prefix>
        <BlockIcon />
      </Chip.Prefix>
      frozen
    </Chip>
  ) : freeze === "proposed" ? (
    <Chip size="condensed" color="warning">
      proposed
    </Chip>
  ) : null;

export const BudgetRanking = ({
  slos,
  selectedId,
  onSelect,
}: {
  slos: SloStatus[];
  selectedId?: string;
  onSelect: (id: string) => void;
}) => {
  const ranked = slos
    .filter((s) => consumedOf(s) !== undefined)
    .sort((a, b) => (consumedOf(b) ?? 0) - (consumedOf(a) ?? 0));
  const unknown = slos.length - ranked.length;
  return (
    <Surface
      style={{
        padding: 16,
        display: "flex",
        flexDirection: "column",
        gap: 12,
        minWidth: 0,
      }}
    >
      <Flex alignItems="center" gap={8} style={{ minHeight: 32 }}>
        <ToplistIcon />
        <Heading level={5}>Who consumed the most budget</Heading>
      </Flex>
      {ranked.length === 0 && <Text textStyle="small">No evaluated SLO.</Text>}
      <Flex flexDirection="column" gap={8}>
        {ranked.map((s, i) => {
          const consumed = consumedOf(s) ?? 0;
          const tone = consumedTone(consumed);
          const selected = s.id === selectedId;
          return (
            <Surface
              key={s.id}
              as="button"
              type="button"
              onClick={() => onSelect(s.id)}
              aria-pressed={selected}
              style={{
                textAlign: "left",
                cursor: "pointer",
                font: "inherit",
                color: "inherit",
                padding: 12,
                display: "flex",
                flexDirection: "column",
                gap: 8,
                border: `1px solid ${selected ? Colors.Border.Primary.Accent : "transparent"}`,
              }}
            >
              <Flex alignItems="flex-start" gap={8} style={{ minWidth: 0 }}>
                <Text
                  textStyle="small"
                  style={{ color: Colors.Text.Neutral.Subdued, width: 16, flexShrink: 0, lineHeight: "20px", fontVariantNumeric: "tabular-nums" }}
                >
                  {i + 1}
                </Text>
                <Strong
                  style={{
                    flex: 1,
                    minWidth: 0,
                    lineHeight: "20px",
                    overflowWrap: "anywhere",
                  }}
                >
                  {s.name}
                </Strong>
                <span style={{ flexShrink: 0, display: "flex" }}>
                  <FreezeChip freeze={s.freeze} />
                </span>
                <Text
                  style={{ fontWeight: 600, color: toneText(tone), flexShrink: 0, lineHeight: "20px", fontVariantNumeric: "tabular-nums" }}
                >{`${Math.round(consumed)}%`}</Text>
              </Flex>
              <ProgressBar
                value={Math.min(100, consumed)}
                max={100}
                density="condensed"
                color={tone}
                aria-label={`${s.name}: ${Math.round(consumed)}% of the error budget consumed`}
              />
              <Text
                textStyle="small"
                style={{ color: Colors.Text.Neutral.Subdued }}
              >
                {`${s.value ?? "—"}% vs ${s.target}% target · burn ${fmtBurn(s.burnRate)}${s.owner ? ` · ${s.owner}` : ""}`}
              </Text>
            </Surface>
          );
        })}
      </Flex>
      {unknown > 0 && (
        <Text
          textStyle="small"
          style={{ color: Colors.Text.Neutral.Subdued }}
        >{`${unknown} SLO${unknown === 1 ? "" : "s"} could not be evaluated.`}</Text>
      )}
    </Surface>
  );
};

/* ---------- Freeze table ---------- */

type FreezeState = "frozen" | "proposed" | "free" | "released" | "rejected";

export interface FreezeRow {
  id: string;
  name: string;
  state: FreezeState;
  reason: string;
  decision: { who?: string; text: string; deadline?: string };
  since?: string;
  exit: string;
}

const initials = (s: string) =>
  s
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() ?? "")
    .join("") || "?";

/** Only what the approval states: the maximum duration the SLO Agent asked for. */
const exitOf = (a?: Approval) => {
  const h = a?.request.params?.maxHours;
  return typeof h === "number" ? `Lifted after ${h} h at the latest` : "—";
};

const matches = (a: Approval, s: SloStatus) =>
  a.request.target === s.name || a.request.target === s.id;

/**
 * One row per SLO that is frozen, proposed or being watched. The state always comes from the SLO snapshot
 * (the gateway keeps it current); the latest freeze approval for the SLO only adds reason and decision.
 * Approvals whose target matches no SLO are counted, not shown, so the table never disagrees with the KPIs.
 */
export function buildFreezeRows(
  slos: SloStatus[],
  approvals: Approval[],
): { rows: FreezeRow[]; unmatched: number } {
  const freezeApprovals = approvals
    .filter(
      (a) =>
        a.request.action === "freeze-deployments" ||
        a.request.action === "unfreeze-deployments",
    )
    .sort((a, b) => b.requestedAt.localeCompare(a.requestedAt));
  const rows: FreezeRow[] = [];
  const used = new Set<string>();
  for (const s of slos) {
    const a = freezeApprovals.find((x) => matches(x, s));
    if (a) used.add(a.id);
    const consumed = consumedOf(s);
    const r = riskOf(s);
    const freeze = s.freeze ?? "none";
    let state: FreezeState;
    if (freeze === "active") state = "frozen";
    else if (freeze === "proposed") state = "proposed";
    else if (
      a?.request.action === "unfreeze-deployments" &&
      a.status === "approved"
    )
      state = "released";
    else if (
      a?.request.action === "freeze-deployments" &&
      a.status === "rejected"
    )
      state = "rejected";
    else if (r === "watch" || r === "at-risk" || r === "exhausted")
      state = "free";
    else continue;
    const decision: FreezeRow["decision"] = !a
      ? {
          text:
            state === "frozen"
              ? "No approval record in ACC"
              : state === "proposed"
                ? "Proposal recorded by the SLO Agent"
                : "—",
        }
      : a.status === "pending"
        ? {
            who: a.approverRole,
            text: `Waiting for ${a.approverRole}`,
            deadline: a.expiresAt,
          }
        : a.status === "expired"
          ? { text: `Expired without a decision ${ago(a.expiresAt)}` }
          : {
              who: a.decidedBy,
              text: `${a.decidedBy ?? "Someone"} ${a.status} at ${clock(a.decidedAt)}`,
            };
    rows.push({
      id: s.id,
      name: s.name,
      state,
      reason:
        a &&
        (state === "frozen" || state === "proposed" || state === "rejected")
          ? a.request.reason
          : `${state === "free" ? "Watching: " : ""}${consumed ?? "?"}% of the budget used, burn ${fmtBurn(s.burnRate)}`,
      decision,
      since:
        state === "frozen" && a?.status === "approved"
          ? a.decidedAt
          : undefined,
      exit: state === "frozen" || state === "proposed" ? exitOf(a) : "—",
    });
  }
  const unmatched = freezeApprovals.filter(
    (a) => a.status === "pending" && !used.has(a.id),
  ).length;
  const order: Record<FreezeState, number> = {
    frozen: 0,
    proposed: 1,
    free: 2,
    rejected: 3,
    released: 4,
  };
  return {
    rows: rows.sort((a, b) => order[a.state] - order[b.state]),
    unmatched,
  };
}

const STATE: Record<
  FreezeState,
  { color: Tone; text: string; icon?: React.ReactNode }
> = {
  frozen: { color: "critical", text: "Frozen", icon: <BlockIcon /> },
  proposed: { color: "warning", text: "Proposed", icon: <WarningIcon /> },
  free: { color: "neutral", text: "Free" },
  rejected: { color: "neutral", text: "Rejected" },
  released: { color: "success", text: "Released", icon: <CheckmarkIcon /> },
};

const Countdown = ({ until }: { until: string }) => {
  const left = Math.max(
    0,
    Math.round((new Date(until).getTime() - Date.now()) / 1000),
  );
  const m = Math.floor(left / 60);
  return (
    <Text style={{ fontFamily: "monospace", fontWeight: 600 }}>
      {left === 0 ? "expired" : `${m}:${String(left % 60).padStart(2, "0")}`}
    </Text>
  );
};

export const freezeColumns: DataTableColumnDef<FreezeRow>[] = [
  {
    id: "name",
    header: "SLO / application",
    accessor: "name",
    width: "content",
    cell: ({ rowData }) => (
      <DataTable.DefaultCell>
        <Strong>{rowData.name}</Strong>
      </DataTable.DefaultCell>
    ),
  },
  {
    id: "state",
    header: "State",
    accessor: "state",
    width: 120,
    cell: ({ rowData }) => {
      const st = STATE[rowData.state];
      return (
        <DataTable.DefaultCell>
          <Chip size="condensed" color={st.color}>
            {st.icon && <Chip.Prefix>{st.icon}</Chip.Prefix>}
            {st.text}
          </Chip>
        </DataTable.DefaultCell>
      );
    },
  },
  {
    id: "reason",
    header: "Reason",
    accessor: "reason",
    minWidth: 220,
    cell: ({ rowData }) => (
      <DataTable.DefaultCell>
        <Text textStyle="small">{rowData.reason}</Text>
      </DataTable.DefaultCell>
    ),
  },
  {
    id: "decision",
    header: "Decision",
    accessor: (r: FreezeRow) => r.decision.text,
    minWidth: 220,
    cell: ({ rowData }) => (
      <DataTable.DefaultCell>
        <Flex alignItems="center" gap={8}>
          {rowData.decision.who && (
            <Avatar
              size="small"
              abbreviation={initials(rowData.decision.who)}
            />
          )}
          <Text textStyle="small">{rowData.decision.text}</Text>
          {rowData.decision.deadline && (
            <Countdown until={rowData.decision.deadline} />
          )}
        </Flex>
      </DataTable.DefaultCell>
    ),
  },
  {
    id: "since",
    header: "Since",
    accessor: (r: FreezeRow) => r.since ?? "",
    width: 110,
    cell: ({ rowData }) => (
      <DataTable.DefaultCell>
        <Text textStyle="small">
          {rowData.since ? ago(rowData.since) : "—"}
        </Text>
      </DataTable.DefaultCell>
    ),
  },
  {
    id: "exit",
    header: "Exit criterion",
    accessor: "exit",
    minWidth: 180,
    cell: ({ rowData }) => (
      <DataTable.DefaultCell>
        <Text textStyle="small">{rowData.exit}</Text>
      </DataTable.DefaultCell>
    ),
  },
];
