/**
 * Mission Control building blocks drawn after mockup M1: the lens ring, the incident phase rail and the agents'
 * constellation around the Incident Commander. Colours come from Strato design tokens only.
 */
import React from "react";
import { Flex } from "@dynatrace/strato-components/layouts";
import { Text, Strong } from "@dynatrace/strato-components/typography";
import { CheckmarkIcon } from "@dynatrace/strato-icons";
import Colors from "@dynatrace/strato-design-tokens/colors";
import type { AgentRunState, IncidentStatus } from "../../core/model";
import { agentName } from "../../core/agents";

export type Tone = "success" | "warning" | "critical" | "neutral" | "ai";

export const toneColor = (t: Tone): string =>
  t === "success"
    ? Colors.Charts.Status.Ideal.Default
    : t === "warning"
      ? Colors.Charts.Status.Warning.Default
      : t === "critical"
        ? Colors.Charts.Status.Critical.Default
        : t === "ai"
          ? Colors.Charts.Categorical.Color08.Default
          : Colors.Border.Neutral.Accent;

/** A ring gauge with the value in its centre. `value` is 0..100; undefined draws an empty ring with a dash. */
export const Ring = ({ value, label, tone, size = 112 }: { value?: number; label: string; tone: Tone; size?: number }) => {
  const r = size / 2 - 9;
  const c = 2 * Math.PI * r;
  const v = value === undefined ? 0 : Math.max(0, Math.min(100, value));
  return (
    <div style={{ position: "relative", width: size, height: size, flex: "none" }} role="img" aria-label={`${label}: ${value === undefined ? "no data" : `${Math.round(v)}%`}`}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={Colors.Border.Neutral.Default} strokeWidth={9} />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={toneColor(tone)}
          strokeWidth={9}
          strokeLinecap="round"
          strokeDasharray={`${(c * v) / 100} ${c}`}
          transform={`rotate(-90 ${size / 2} ${size / 2})`}
        />
      </svg>
      <div style={{ position: "absolute", inset: 0, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center" }}>
        <span style={{ fontSize: 24, fontWeight: 700, fontVariantNumeric: "tabular-nums" }}>{value === undefined ? "—" : `${Math.round(v)}%`}</span>
        <span style={{ fontSize: 11, color: Colors.Text.Neutral.Subdued }}>{label}</span>
      </div>
    </div>
  );
};

const PHASES: { key: string; label: string; reached: (s: IncidentStatus) => boolean; current: (s: IncidentStatus) => boolean }[] = [
  { key: "detected", label: "Detected", reached: () => true, current: () => false },
  { key: "declared", label: "Declared", reached: () => true, current: (s) => s === "declared" },
  { key: "investigated", label: "Investigated", reached: (s) => s !== "declared", current: (s) => s === "investigating" },
  { key: "mitigation", label: "Mitigation", reached: (s) => ["mitigating", "monitoring", "resolved", "closed"].includes(s), current: (s) => s === "mitigating" },
  { key: "verification", label: "Verification", reached: (s) => ["monitoring", "resolved", "closed"].includes(s), current: (s) => s === "monitoring" },
  { key: "closed", label: "Closed", reached: (s) => s === "resolved" || s === "closed", current: () => false },
];

/** The incident's phases as a rail: done phases checked, the current one numbered and accented. */
export const PhaseRail = ({ status }: { status: IncidentStatus }) => (
  <Flex gap={4} alignItems="center" flexWrap="wrap" aria-label="Incident phases">
    {PHASES.map((p, i) => {
      const current = p.current(status);
      const done = p.reached(status) && !current;
      const dot = done ? Colors.Charts.Status.Ideal.Default : current ? Colors.Charts.Categorical.Color08.Default : "transparent";
      return (
        <React.Fragment key={p.key}>
          {i > 0 && (
            <span
              style={{
                width: 16,
                borderTop: `2px ${done || current ? "solid" : "dashed"} ${done ? Colors.Charts.Status.Ideal.Default : Colors.Border.Neutral.Default}`,
              }}
            />
          )}
          <Flex gap={4} alignItems="center">
            <span
              style={{
                width: 18,
                height: 18,
                borderRadius: 9,
                background: dot,
                border: done || current ? "none" : `1.5px solid ${Colors.Border.Neutral.Accent}`,
                color: Colors.Text.Neutral.OnAccent.Default,
                display: "inline-flex",
                alignItems: "center",
                justifyContent: "center",
                fontSize: 10,
                fontWeight: 700,
              }}
            >
              {done ? <CheckmarkIcon size="small" /> : current ? i + 1 : <span style={{ color: Colors.Text.Neutral.Subdued }}>{i + 1}</span>}
            </span>
            <Text textStyle="small" style={{ fontWeight: current ? 700 : 400, color: done || current ? undefined : Colors.Text.Neutral.Subdued }}>
              {p.label}
            </Text>
          </Flex>
        </React.Fragment>
      );
    })}
  </Flex>
);

/** Names short enough for a node of the constellation; the full name stays in the tooltip. */
const shortName = (n: string) =>
  n
    .replace(/ \(Dynatrace\)$/, "")
    .replace(/ Agent$/, "")
    .replace(/ Troubleshooting$/, "")
    .replace(/ Operations$/, "");

const STATE_TONE: Record<AgentRunState, Tone> = { working: "ai", waiting: "warning", done: "success", failed: "critical", idle: "neutral" };
const STATE_TEXT: Record<AgentRunState, string> = { working: "working", waiting: "waiting for a person", done: "done", failed: "failed", idle: "idle" };

const AgentNode = ({ id, state, note }: { id: string; state: AgentRunState; note?: string }) => {
  const tone = STATE_TONE[state];
  return (
    <div
      style={{
        border: `1.5px ${state === "idle" ? "dashed" : "solid"} ${toneColor(tone)}`,
        borderRadius: 8,
        padding: "6px 10px",
        background: Colors.Background.Surface.Default,
        minWidth: 0,
        opacity: state === "idle" ? 0.75 : 1,
      }}
    >
      <div style={{ fontSize: 12, fontWeight: 700, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }} title={agentName(id)}>
        {shortName(agentName(id))}
      </div>
      <div style={{ fontSize: 11, color: Colors.Text.Neutral.Subdued, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
        {state === "done" ? "✓ " : state === "working" ? "● " : state === "waiting" ? "■ " : "— "}
        {note ?? STATE_TEXT[state]}
      </div>
    </div>
  );
};

/**
 * The agents of one incident around the Incident Commander (mockup M1 focal point). Left: investigators; right:
 * the agents that act or record. Lines are solid for working/done agents and dashed for waiting or idle ones.
 */
export const Constellation = ({ agents }: { agents: { id: string; state: AgentRunState; note?: string }[] }) => {
  const list = agents.filter((a) => a.id !== "incident-commander");
  const half = Math.ceil(list.length / 2);
  const left = list.slice(0, half);
  const right = list.slice(half);
  const H = Math.max(left.length, right.length, 1) * 64 + 8;
  const W = 1000;
  const line = (side: "l" | "r", i: number, n: number, state: AgentRunState) => {
    const y = n === 0 ? H / 2 : (H / n) * (i + 0.5);
    const x1 = side === "l" ? 260 : 740;
    const x2 = side === "l" ? 430 : 570;
    const dashed = state === "waiting" || state === "idle";
    return (
      <path
        key={`${side}${i}`}
        d={`M${x1} ${y} C ${(x1 + x2) / 2} ${y}, ${(x1 + x2) / 2} ${H / 2}, ${x2} ${H / 2}`}
        fill="none"
        stroke={state === "waiting" ? Colors.Charts.Status.Warning.Default : state === "working" ? Colors.Charts.Categorical.Color08.Default : Colors.Border.Neutral.Accent}
        strokeWidth={1.4}
        strokeDasharray={dashed ? "4 4" : undefined}
        vectorEffect="non-scaling-stroke"
      />
    );
  };
  return (
    <div style={{ position: "relative", height: H, minHeight: 128, flex: "none" }}>
      <svg width="100%" height={H} viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" style={{ position: "absolute", inset: 0 }} aria-hidden>
        {left.map((a, i) => line("l", i, left.length, a.state))}
        {right.map((a, i) => line("r", i, right.length, a.state))}
      </svg>
      <div style={{ position: "absolute", inset: 0, display: "grid", gridTemplateColumns: "26% 1fr 26%", alignItems: "center" }}>
        <div style={{ display: "grid", gridTemplateRows: `repeat(${Math.max(left.length, 1)}, 1fr)`, height: "100%", alignItems: "center", gap: 6 }}>
          {left.map((a) => (
            <AgentNode key={a.id} {...a} />
          ))}
        </div>
        <div style={{ display: "flex", justifyContent: "center" }}>
          <div
            style={{
              width: 104,
              height: 104,
              borderRadius: 52,
              border: `2px solid ${Colors.Charts.Categorical.Color08.Default}`,
              boxShadow: `0 0 0 6px ${Colors.Background.Container.Neutral.Default}`,
              background: Colors.Background.Surface.Default,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              textAlign: "center",
              padding: 8,
            }}
          >
            <Text textStyle="small">
              <Strong>Incident Commander</Strong>
            </Text>
          </div>
        </div>
        <div style={{ display: "grid", gridTemplateRows: `repeat(${Math.max(right.length, 1)}, 1fr)`, height: "100%", alignItems: "center", gap: 6 }}>
          {right.map((a) => (
            <AgentNode key={a.id} {...a} />
          ))}
        </div>
      </div>
    </div>
  );
};

/** Live dot + label, used for "LIVE" markers. Static when the user prefers reduced motion (no animation used). */
export const Live = () => (
  <Flex gap={4} alignItems="center">
    <span style={{ width: 7, height: 7, borderRadius: 4, background: Colors.Charts.Status.Critical.Default }} />
    <span style={{ fontSize: 11, letterSpacing: 1.5, fontWeight: 700, color: Colors.Text.Critical.Default }}>LIVE</span>
  </Flex>
);
