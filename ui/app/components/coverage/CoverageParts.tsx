/**
 * Building blocks of the Coverage screen: score header, entity × capability matrix, coverage per lens
 * and the Coverage Agent's recommendations. Cells carry a symbol and a colour, so the matrix reads
 * without colour too: ✓ active, ◐ partial, ✕ gap, — not applicable, ? not assessed.
 */
import React, { useState } from "react";
import { Flex, Surface } from "@dynatrace/strato-components/layouts";
import { Heading, Strong, Text } from "@dynatrace/strato-components/typography";
import { Chip, ProgressBar, ProgressCircle } from "@dynatrace/strato-components/content";
import { Tooltip } from "@dynatrace/strato-components/overlays";
import {
  ApplicationsIcon,
  ContainerIcon,
  DatabaseIcon,
  HostsIcon,
  InformationIcon,
  LineChartIcon,
  LogsIcon,
  MoneyIcon,
  ProcessIcon,
  RouterIcon,
  SecurityIcon,
  ServicesIcon,
  TracesIcon,
  UserSessionsIcon,
  XmarkIcon,
} from "@dynatrace/strato-icons";
import Colors from "@dynatrace/strato-design-tokens/colors";
import type { CoverageItem, CoverageSnapshot } from "../../core/model";
import { LevelChip } from "../ui";
import { ago, clock } from "../format";
import { CAPABILITIES, lensScores, matrixStats, rowScore, type CapabilityId, type CellState, type CoverageMatrix, type EntityKind, type Lens } from "../../data/coverage-matrix";

type Tone = "neutral" | "primary" | "success" | "warning" | "critical";

const scoreTone = (s: number | undefined): Tone => (s === undefined ? "neutral" : s >= 90 ? "success" : s >= 60 ? "warning" : "critical");
const toneText = (t: Tone) =>
  t === "critical" ? Colors.Text.Critical.Default : t === "warning" ? Colors.Text.Warning.Default : t === "success" ? Colors.Text.Success.Default : Colors.Text.Neutral.Default;

const CAP_ICON: Record<CapabilityId, React.ReactNode> = {
  fullstack: <HostsIcon size="small" />,
  traces: <TracesIcon size="small" />,
  logs: <LogsIcon size="small" />,
  runtime: <LineChartIcon size="small" />,
  rum: <UserSessionsIcon size="small" />,
  vulns: <SecurityIcon size="small" />,
  bizevents: <MoneyIcon size="small" />,
};

const KIND_ICON: Record<EntityKind, React.ReactNode> = {
  service: <ServicesIcon />,
  database: <DatabaseIcon />,
  ingress: <RouterIcon />,
  cluster: <ContainerIcon />,
  frontend: <ApplicationsIcon />,
  host: <HostsIcon />,
  process: <ProcessIcon />,
};

/* ---------- Header ---------- */

export const CoverageHeader = ({ coverage, matrix, loading }: { coverage?: CoverageSnapshot; matrix: CoverageMatrix; loading?: boolean }) => {
  const stats = matrixStats(matrix);
  const score = coverage?.score;
  const checks = coverage?.items ?? [];
  const passing = checks.filter((i) => i.covered).length;
  return (
    <Surface style={{ padding: 16 }}>
      <Flex justifyContent="space-between" alignItems="center" gap={24} flexWrap="wrap">
        <Flex alignItems="center" gap={16} flexWrap="wrap">
          <ProgressCircle value={loading ? "indeterminate" : (score ?? 0)} color={scoreTone(score) === "neutral" ? "primary" : scoreTone(score)} aria-label={`Coverage score ${score ?? "unknown"}%`} />
          <Flex flexDirection="column" gap={0}>
            <Text textStyle="small" style={{ textTransform: "uppercase", letterSpacing: "0.08em", fontWeight: 600, color: Colors.Text.Neutral.Subdued }}>
              Observability coverage
            </Text>
            <Flex alignItems="baseline" gap={12} flexWrap="wrap">
              <Text style={{ fontSize: 48, lineHeight: "56px", fontWeight: 600, fontVariantNumeric: "tabular-nums", color: toneText(scoreTone(score)) }}>{score === undefined ? "—" : `${score}%`}</Text>
              <Text style={{ color: Colors.Text.Neutral.Subdued, maxWidth: 260 }}>
                {checks.length ? `${passing} of ${checks.length} Coverage Agent checks pass` : "No Coverage Agent scan yet"}
              </Text>
            </Flex>
          </Flex>
          <Flex gap={8} flexWrap="wrap">
            <Chip size="condensed">{`${matrix.rows.length} entities`}</Chip>
            <Chip size="condensed" color={stats.gaps ? "critical" : "neutral"}>
              <Chip.Prefix>
                <XmarkIcon />
              </Chip.Prefix>
              {`${stats.gaps} gap${stats.gaps === 1 ? "" : "s"}`}
            </Chip>
            <Chip size="condensed" color={stats.partial ? "warning" : "neutral"}>{`◐ ${stats.partial} partial`}</Chip>
            {stats.unassessed > 0 && <Chip size="condensed">{`? ${stats.unassessed} not assessed`}</Chip>}
          </Flex>
        </Flex>
        <Flex flexDirection="column" alignItems="flex-end" gap={8}>
          <Flex alignItems="center" gap={8}>
            <Text textStyle="small" style={{ color: Colors.Text.Neutral.Subdued }}>
              Scope
            </Text>
            <Chip size="condensed" color="primary">
              {matrix.source === "demo" ? "Demonstration entities" : "Smartscape services and frontends"}
            </Chip>
          </Flex>
          <Text textStyle="small" style={{ color: Colors.Text.Neutral.Subdued }}>
            {coverage ? `Coverage Agent scan at ${clock(coverage.evaluatedAt)} · ${ago(coverage.evaluatedAt)}` : "Install the Coverage Agent workflow, or load the demonstration scenario."}
          </Text>
        </Flex>
      </Flex>
    </Surface>
  );
};

/* ---------- Matrix ---------- */

const CELL: Record<CellState, { symbol: string; text: string; bg: string; border: string; color: string }> = {
  active: { symbol: "✓", text: "", bg: Colors.Background.Container.Success.Default, border: "transparent", color: Colors.Text.Success.Default },
  // Only gaps carry a word: it is the state the eye must find, and it fits the narrowest cell at 1280 px.
  partial: { symbol: "◐", text: "", bg: Colors.Background.Container.Warning.Default, border: "transparent", color: Colors.Text.Warning.Default },
  gap: { symbol: "✕", text: "gap", bg: Colors.Background.Container.Critical.Default, border: Colors.Border.Critical.Accent, color: Colors.Text.Critical.Default },
  na: { symbol: "—", text: "", bg: Colors.Background.Container.Neutral.Subdued, border: "transparent", color: Colors.Text.Neutral.Subdued },
  unassessed: { symbol: "?", text: "", bg: "transparent", border: Colors.Border.Neutral.Default, color: Colors.Text.Neutral.Subdued },
};

const CELL_LABEL: Record<CellState, string> = { active: "Active", partial: "Partial", gap: "Gap", na: "Does not apply", unassessed: "Not assessed" };

const Cell = ({ state, label }: { state: CellState; label: string }) => {
  const c = CELL[state];
  return (
    <Tooltip text={`${label}: ${CELL_LABEL[state]}`}>
      <div
        role="img"
        aria-label={`${label}: ${CELL_LABEL[state]}`}
        style={{
          height: "100%",
          minHeight: 44,
          padding: "0 4px",
          borderRadius: 6,
          background: c.bg,
          border: `1px ${state === "unassessed" ? "dashed" : "solid"} ${c.border}`,
          color: c.color,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          gap: 8,
          fontSize: 12,
          whiteSpace: "nowrap",
          overflow: "hidden",
          fontWeight: state === "gap" ? 600 : 400,
          fontFamily: state === "gap" ? "monospace" : undefined,
          minWidth: 0,
        }}
      >
        <span>{c.symbol}</span>
        {c.text && <span>{c.text}</span>}
      </div>
    </Tooltip>
  );
};

const LEGEND: CellState[] = ["active", "partial", "gap", "na", "unassessed"];

export const CoverageMatrixView = ({ matrix, loading, error }: { matrix: CoverageMatrix; loading?: boolean; error?: string }) => {
  const stats = matrixStats(matrix);
  const cols = `minmax(240px, 1.2fr) repeat(${CAPABILITIES.length}, minmax(60px, 1fr))`;
  return (
    <Surface style={{ padding: 16, display: "flex", flexDirection: "column", gap: 12, minWidth: 0 }}>
      <Flex justifyContent="space-between" alignItems="center" gap={8} flexWrap="wrap">
        <Heading level={5}>What runs × what Dynatrace monitors</Heading>
        <Text textStyle="small" style={{ color: Colors.Text.Neutral.Subdued }}>
          {`Source: ${matrix.source === "demo" ? "demonstration scenario" : "Smartscape"} · ${stats.applicable} assessed capabilities`}
        </Text>
      </Flex>
      <div style={{ overflowX: "auto" }}>
        <div style={{ display: "grid", gridTemplateColumns: cols, gap: 8, alignItems: "stretch", minWidth: 716 }}>
          <Text textStyle="small" style={{ color: Colors.Text.Neutral.Subdued, alignSelf: "end" }}>
            Entity · technology
          </Text>
          {CAPABILITIES.map((c) => (
            <Flex key={c.id} flexDirection="column" alignItems="center" gap={4} style={{ color: Colors.Text.Neutral.Subdued, textAlign: "center" }}>
              {CAP_ICON[c.id]}
              <Text textStyle="small" style={{ lineHeight: "14px" }}>
                {c.label}
              </Text>
            </Flex>
          ))}
          {matrix.rows.map((r) => {
            const s = rowScore(r).score;
            const worst = Object.values(r.cells).includes("gap") && (s ?? 100) < 50;
            return (
              <React.Fragment key={r.id}>
                <Surface
                  style={{
                    padding: "8px 12px",
                    display: "flex",
                    alignItems: "center",
                    gap: 8,
                    minWidth: 0,
                    borderLeft: `3px solid ${worst ? Colors.Border.Critical.Accent : "transparent"}`,
                  }}
                >
                  <span style={{ color: Colors.Icon.Neutral.Subdued, display: "flex", alignSelf: "flex-start", marginTop: 2 }}>{KIND_ICON[r.kind]}</span>
                  <Flex flexDirection="column" gap={0} style={{ flex: 1, minWidth: 0 }}>
                    <Flex alignItems="baseline" justifyContent="space-between" gap={8}>
                      <Strong style={{ minWidth: 0, overflowWrap: "anywhere" }}>{r.name}</Strong>
                      <Text style={{ fontWeight: 600, flexShrink: 0, fontVariantNumeric: "tabular-nums", color: toneText(scoreTone(s)) }}>{s === undefined ? "—" : `${s}%`}</Text>
                    </Flex>
                    <Text textStyle="small" style={{ color: Colors.Text.Neutral.Subdued, overflowWrap: "anywhere" }}>
                      {r.tech}
                    </Text>
                  </Flex>
                </Surface>
                {CAPABILITIES.map((c) => (
                  <Cell key={c.id} state={r.cells[c.id]} label={`${r.name} · ${c.label}`} />
                ))}
              </React.Fragment>
            );
          })}
        </div>
      </div>
      {loading && <Text textStyle="small">Reading Smartscape…</Text>}
      {error && <Text textStyle="small" style={{ color: Colors.Text.Critical.Default }}>{`Smartscape query failed: ${error}`}</Text>}
      {!loading && !error && matrix.rows.length === 0 && <Text textStyle="small">Smartscape returned no service or frontend.</Text>}
      <Flex justifyContent="space-between" alignItems="center" gap={8} flexWrap="wrap">
        <Flex gap={12} flexWrap="wrap">
          {LEGEND.filter((l) => l !== "unassessed" || stats.unassessed > 0).map((l) => (
            <Flex key={l} alignItems="center" gap={4}>
              <span
                style={{
                  width: 18,
                  height: 18,
                  borderRadius: 4,
                  background: CELL[l].bg,
                  border: `1px ${l === "unassessed" ? "dashed" : "solid"} ${CELL[l].border}`,
                  color: CELL[l].color,
                  display: "inline-flex",
                  alignItems: "center",
                  justifyContent: "center",
                  fontSize: 11,
                }}
              >
                {CELL[l].symbol}
              </span>
              <Text textStyle="small">{CELL_LABEL[l]}</Text>
            </Flex>
          ))}
        </Flex>
        <Text textStyle="small" style={{ color: Colors.Text.Neutral.Subdued }}>
          Score: active counts 1, partial 0.5
        </Text>
      </Flex>
      {matrix.note && <Text textStyle="small" style={{ color: Colors.Text.Neutral.Subdued }}>{matrix.note}</Text>}
    </Surface>
  );
};

/* ---------- Coverage per lens ---------- */

const LENS_META: Record<Lens, { sub: string; icon: React.ReactNode }> = {
  NOC: { sub: "operations", icon: <HostsIcon size="small" /> },
  SOC: { sub: "security", icon: <SecurityIcon size="small" /> },
  BOC: { sub: "business", icon: <MoneyIcon size="small" /> },
};

export const LensCoverage = ({ matrix }: { matrix: CoverageMatrix }) => (
  <Surface style={{ padding: 16, display: "flex", flexDirection: "column", gap: 12, minWidth: 0 }}>
    <Heading level={5}>Coverage per lens</Heading>
    {lensScores(matrix).map((l) => (
      <Flex key={l.lens} flexDirection="column" gap={4}>
        <Flex justifyContent="space-between" alignItems="center">
          <Flex alignItems="center" gap={8}>
            {LENS_META[l.lens].icon}
            <Strong>{l.lens}</Strong>
            <Text textStyle="small" style={{ color: Colors.Text.Neutral.Subdued }}>
              {`· ${LENS_META[l.lens].sub}`}
            </Text>
          </Flex>
          <Text style={{ fontWeight: 600, fontVariantNumeric: "tabular-nums", color: toneText(scoreTone(l.score)) }}>{l.score === undefined ? "not assessed" : `${l.score}%`}</Text>
        </Flex>
        <ProgressBar
          value={l.score ?? 0}
          max={100}
          density="condensed"
          color={l.score === undefined ? "neutral" : scoreTone(l.score) === "neutral" ? "primary" : scoreTone(l.score)}
          aria-label={`${l.lens} coverage ${l.score ?? "not assessed"}`}
        />
      </Flex>
    ))}
    <Text textStyle="small" style={{ color: Colors.Text.Neutral.Subdued }}>
      From the matrix: NOC counts Full-Stack, traces, logs, runtime metrics and real user; SOC counts vulnerabilities; BOC counts business events.
    </Text>
  </Surface>
);

/* ---------- Recommendations ---------- */

const KIND_TEXT: Record<CoverageItem["kind"], string> = {
  service: "Services",
  technology: "Technology",
  frontend: "Frontends",
  host: "Hosts",
  bizevents: "Business events",
  slo: "SLOs",
  ownership: "Ownership",
};

export const Recommendations = ({ items }: { items: CoverageItem[] }) => {
  const recs = items.filter((i) => !i.covered && i.recommendation);
  const [open, setOpen] = useState(0);
  return (
    <Flex flexDirection="column" gap={12} style={{ minWidth: 0 }}>
      {/* Same top inset as the matrix card, so both titles sit on one line. */}
      <Flex alignItems="baseline" gap={8} flexWrap="wrap" style={{ paddingTop: 16 }}>
        <Heading level={5}>Coverage Agent recommendations</Heading>
        <Text textStyle="small" style={{ color: Colors.Text.Neutral.Subdued }}>
          the agent recommends (L1), people enable
        </Text>
      </Flex>
      {recs.length === 0 && (
        <Surface style={{ padding: 16 }}>
          <Text textStyle="small">No open gap: every Coverage Agent check passes.</Text>
        </Surface>
      )}
      {recs.map((r, i) => {
        const expanded = i === open;
        return (
          <Surface
            key={r.scope}
            as="button"
            type="button"
            aria-expanded={expanded}
            onClick={() => setOpen(i)}
            style={{
              textAlign: "left",
              cursor: "pointer",
              font: "inherit",
              color: "inherit",
              padding: 16,
              display: "flex",
              flexDirection: "column",
              gap: 8,
              border: `1px solid ${expanded ? Colors.Border.Primary.Accent : "transparent"}`,
            }}
          >
            <Flex alignItems="flex-start" gap={12}>
              <span
                style={{
                  minWidth: 22,
                  height: 22,
                  borderRadius: 4,
                  display: "inline-flex",
                  alignItems: "center",
                  justifyContent: "center",
                  fontWeight: 600,
                  fontSize: 12,
                  background: expanded ? Colors.Background.Container.Primary.Accent : Colors.Background.Container.Neutral.Default,
                  color: expanded ? Colors.Text.Primary.OnAccent.Default : Colors.Text.Neutral.Default,
                }}
              >
                {i + 1}
              </span>
              <Strong style={{ flex: 1, fontSize: expanded ? 16 : undefined, lineHeight: expanded ? "22px" : undefined }}>{r.recommendation}</Strong>
              {!expanded && (
                <span style={{ flexShrink: 0, display: "flex" }}>
                  <LevelChip level={r.level} />
                </span>
              )}
            </Flex>
            {expanded ? (
              <>
                <Flex gap={8} flexWrap="wrap">
                  <Chip size="condensed" color="critical">
                    <Chip.Prefix>
                      <XmarkIcon />
                    </Chip.Prefix>
                    {`closes the ${KIND_TEXT[r.kind].toLowerCase()} gap`}
                  </Chip>
                  <Chip size="condensed">{r.scope}</Chip>
                </Flex>
                {r.gap && (
                  <Flex gap={8} alignItems="flex-start">
                    <span style={{ color: Colors.Icon.Neutral.Subdued, display: "flex", marginTop: 2 }}>
                      <InformationIcon size="small" />
                    </span>
                    <Flex flexDirection="column" gap={4}>
                      <Text textStyle="small" style={{ textTransform: "uppercase", letterSpacing: "0.06em", fontWeight: 600, color: Colors.Text.Neutral.Subdued }}>
                        Why
                      </Text>
                      <Text textStyle="small">{r.gap}</Text>
                    </Flex>
                  </Flex>
                )}
                <div aria-hidden style={{ height: 1, background: Colors.Border.Neutral.Default }} />
                <Flex alignItems="center" gap={8}>
                  <span style={{ flexShrink: 0, display: "flex" }}>
                    <LevelChip level={r.level} long />
                  </span>
                  <Text textStyle="small" style={{ color: Colors.Text.Neutral.Subdued }}>
                    Enabling it is a change people make in Dynatrace; ACC does not switch monitoring on.
                  </Text>
                </Flex>
              </>
            ) : (
              r.gap && (
                <Text textStyle="small" style={{ color: Colors.Text.Neutral.Subdued, paddingLeft: 32 }}>
                  {r.gap}
                </Text>
              )
            )}
          </Surface>
        );
      })}
    </Flex>
  );
};

