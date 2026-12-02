/**
 * Shared presentation pieces. Colour carries meaning and is always paired with text:
 * severity P1–P5, amber = a person must decide (L2), violet = an agent is acting (L3 / Dynatrace Intelligence).
 * Strato components and design tokens only.
 */
import React from "react";
import { Flex, Surface } from "@dynatrace/strato-components/layouts";
import { Heading, Text } from "@dynatrace/strato-components/typography";
import { Chip, HealthIndicator, Markdown, ProgressBar } from "@dynatrace/strato-components/content";
import Colors from "@dynatrace/strato-design-tokens/colors";
import type { AgentRunState, AutonomyLevel, IncidentStatus, Severity } from "../core/model";
import { LEVEL_TEXT } from "../core/policy";
import { STATUS_TEXT } from "../core/commander";

type ChipColor = "neutral" | "primary" | "success" | "warning" | "critical";

const SEV: Record<Severity, { color: ChipColor; accent: boolean }> = {
  P1: { color: "critical", accent: true },
  P2: { color: "critical", accent: false },
  P3: { color: "warning", accent: false },
  P4: { color: "primary", accent: false },
  P5: { color: "neutral", accent: false },
};

export const SeverityChip = ({ severity }: { severity: Severity }) => (
  <Chip size="condensed" color={SEV[severity].color} variant={SEV[severity].accent ? "accent" : undefined} aria-label={`Severity ${severity}`}>
    {severity}
  </Chip>
);

export const LEVEL_COLOR: Record<AutonomyLevel, ChipColor> = { L0: "neutral", L1: "primary", L2: "warning", L3: "success" };

/** Autonomy level chip. L2 is amber because a person decides; L3 means the agent acts and informs. */
export const LevelChip = ({ level, long = false }: { level: AutonomyLevel; long?: boolean }) => (
  <Chip size="condensed" color={LEVEL_COLOR[level]} aria-label={`Autonomy ${level}: ${LEVEL_TEXT[level].name}`}>
    {long ? `${level} · ${LEVEL_TEXT[level].name}` : level}
  </Chip>
);

const STATUS_COLOR: Record<IncidentStatus, ChipColor> = {
  declared: "critical",
  investigating: "warning",
  mitigating: "warning",
  monitoring: "primary",
  resolved: "success",
  closed: "neutral",
};

export const StatusChip = ({ status }: { status: IncidentStatus }) => (
  <Chip size="condensed" color={STATUS_COLOR[status]}>
    {STATUS_TEXT[status]}
  </Chip>
);

const AGENT_HEALTH: Record<AgentRunState, "ideal" | "warning" | "critical" | "neutral" | "good"> = {
  working: "warning",
  waiting: "warning",
  done: "ideal",
  failed: "critical",
  idle: "neutral",
};

const AGENT_TEXT: Record<AgentRunState, string> = { working: "Working", waiting: "Waiting for a person", done: "Done", failed: "Failed", idle: "Idle" };

export const AgentStateIndicator = ({ state }: { state: AgentRunState }) => (
  <HealthIndicator status={AGENT_HEALTH[state]} visual="shape">
    <HealthIndicator.Label>{AGENT_TEXT[state]}</HealthIndicator.Label>
  </HealthIndicator>
);

/** A titled panel. `question` states what the panel answers (one panel, one question). */
export const Panel = ({
  title,
  question,
  actions,
  children,
  style,
  icon,
}: {
  title: string;
  question?: string;
  actions?: React.ReactNode;
  children: React.ReactNode;
  style?: React.CSSProperties;
  icon?: React.ReactNode;
}) => (
  <Surface style={{ padding: 16, display: "flex", flexDirection: "column", gap: 12, minWidth: 0, ...style }}>
    <Flex justifyContent="space-between" alignItems="flex-start" gap={8}>
      <Flex flexDirection="column" gap={2}>
        <Flex alignItems="center" gap={6}>
          {icon}
          <Heading level={5}>{title}</Heading>
        </Flex>
        {question && (
          <Text textStyle="small" style={{ color: Colors.Text.Neutral.Subdued }}>
            {question}
          </Text>
        )}
      </Flex>
      {actions}
    </Flex>
    {children}
  </Surface>
);

/** Large number tile used on Mission Control and summaries. */
export const Kpi = ({
  label,
  value,
  hint,
  tone = "neutral",
  onClick,
  icon,
}: {
  label: string;
  value: React.ReactNode;
  hint?: React.ReactNode;
  tone?: "neutral" | "critical" | "warning" | "success" | "ai";
  onClick?: () => void;
  icon?: React.ReactNode;
}) => {
  const color =
    tone === "critical"
      ? Colors.Text.Critical.Default
      : tone === "warning"
        ? Colors.Text.Warning.Default
        : tone === "success"
          ? Colors.Text.Success.Default
          : tone === "ai"
            ? Colors.Charts.Categorical.Color08.Default
            : Colors.Text.Neutral.Default;
  const body = (
    <Flex flexDirection="column" gap={4} style={{ padding: 4, minWidth: 0 }}>
      <Flex alignItems="center" gap={6} style={{ color: Colors.Text.Neutral.Subdued }}>
        {icon}
        <Text textStyle="small">{label}</Text>
      </Flex>
      <Text style={{ fontSize: 34, lineHeight: "40px", fontWeight: 600, color }}>{value}</Text>
      {hint && (
        <Text textStyle="small" style={{ color: Colors.Text.Neutral.Subdued }}>
          {hint}
        </Text>
      )}
    </Flex>
  );
  return onClick ? (
    <Surface as="button" onClick={onClick} style={{ textAlign: "left", cursor: "pointer", border: "none", font: "inherit", color: "inherit" }}>
      {body}
    </Surface>
  ) : (
    <Surface>{body}</Surface>
  );
};

export const ConfidenceBar = ({ value, label }: { value: number; label?: string }) => (
  <ProgressBar value={Math.round(value * 100)} max={100} density="condensed" color={value >= 0.8 ? "success" : value >= 0.5 ? "warning" : "neutral"} aria-label={label ?? "Confidence"}>
    <ProgressBar.Label>{label ?? "Confidence"}</ProgressBar.Label>
    <ProgressBar.Value>{`${Math.round(value * 100)}%`}</ProgressBar.Value>
  </ProgressBar>
);

export const Subtle = ({ children, style }: { children: React.ReactNode; style?: React.CSSProperties }) => (
  <Text textStyle="small" style={{ color: Colors.Text.Neutral.Subdued, ...style }}>
    {children}
  </Text>
);

export const PageTitle = ({ title, subtitle, actions }: { title: string; subtitle?: string; actions?: React.ReactNode }) => (
  <Flex justifyContent="space-between" alignItems="flex-end" gap={16} flexWrap="wrap" style={{ marginBottom: 16 }}>
    <Flex flexDirection="column" gap={4}>
      <Heading level={2}>{title}</Heading>
      {subtitle && <Text style={{ color: Colors.Text.Neutral.Subdued }}>{subtitle}</Text>}
    </Flex>
    {actions && (
      <Flex gap={8} alignItems="center" flexWrap="wrap">
        {actions}
      </Flex>
    )}
  </Flex>
);

/** Violet marker for content produced by an agent (Dynatrace Intelligence). */
export const AiMark = ({ children }: { children: React.ReactNode }) => (
  <span style={{ color: Colors.Charts.Categorical.Color08.Default, fontWeight: 600 }}>{children}</span>
);

/** Agent-written text (Dynatrace Intelligence returns markdown), labelled so it is never mistaken for a measurement. */
export const AiText = ({ label, text }: { label: string; text: string }) => (
  <div style={{ borderLeft: `3px solid ${Colors.Charts.Categorical.Color08.Default}`, padding: "4px 8px 4px 12px" }}>
    <AiMark>{label}</AiMark>
    <Markdown>{text}</Markdown>
  </div>
);
