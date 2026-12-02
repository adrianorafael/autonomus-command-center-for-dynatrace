/**
 * Incident header: severity, title, ACC id, live clock, human war room and ITSM reference on the first line;
 * the phase rail and who leads on the second.
 */
import React from "react";
import { Flex, Surface } from "@dynatrace/strato-components/layouts";
import { Heading, Text, Strong } from "@dynatrace/strato-components/typography";
import { Chip } from "@dynatrace/strato-components/content";
import { CallIcon, CheckmarkIcon } from "@dynatrace/strato-icons";
import Colors from "@dynatrace/strato-design-tokens/colors";
import { SeverityChip, StatusChip } from "../ui";
import { clock, duration } from "../format";
import { agentName } from "../../core/agents";
import type { Incident } from "../../core/model";
import { Elapsed, LiveMark, MONO, isOpen } from "./live";

const PROVIDER: Record<NonNullable<Incident["humanWarRoom"]>["provider"], string> = { teams: "Teams", meet: "Meet", zoom: "Zoom", slack: "Slack" };
const ITSM: Record<Incident["itsm"]["system"], string> = { servicenow: "ServiceNow", jira: "Jira", none: "ITSM" };

interface Phase {
  label: string;
  at?: string;
}

/** Phases of the rail and the index of the current one. "Closed" is done once the incident is resolved or closed. */
function phases(inc: Incident): { list: Phase[]; current: number } {
  const firstInvestigation = inc.journal.find((e) => e.kind === "hypothesis" || (e.actor === "sre-agent" && e.kind === "agent"));
  const list: Phase[] = [
    { label: "Detected", at: inc.detectedAt },
    { label: "Declared", at: inc.declaredAt },
    { label: "Investigation", at: firstInvestigation?.at },
    { label: "Mitigation" },
    { label: "Verification", at: inc.mitigatedAt },
    { label: "Closed", at: inc.resolvedAt ?? inc.closedAt },
  ];
  const current = { declared: 1, investigating: 2, mitigating: 3, monitoring: 4, resolved: 6, closed: 6 }[inc.status];
  return { list, current };
}

const Step = ({ n, phase, state }: { n: number; phase: Phase; state: "done" | "current" | "next" }) => {
  const ring = state === "done" ? Colors.Background.Container.Success.Accent : state === "current" ? Colors.Background.Container.Primary.Accent : "transparent";
  return (
    <Flex alignItems="center" gap={6} style={{ whiteSpace: "nowrap" }}>
      <span
        aria-hidden
        style={{
          width: 18,
          height: 18,
          borderRadius: "50%",
          display: "inline-flex",
          alignItems: "center",
          justifyContent: "center",
          background: ring,
          border: state === "next" ? `1px solid ${Colors.Border.Neutral.Default}` : "none",
          color: state === "next" ? Colors.Text.Neutral.Subdued : Colors.Background.Surface.Default,
          fontSize: 11,
          fontWeight: 700,
        }}
      >
        {state === "done" ? <CheckmarkIcon size={12} /> : n}
      </span>
      <Text textStyle="small" style={{ fontWeight: state === "current" ? 700 : 400, color: state === "next" ? Colors.Text.Neutral.Subdued : Colors.Text.Neutral.Default }}>
        {phase.label}
      </Text>
      {phase.at && state !== "next" && (
        <Text textStyle="small" style={{ ...MONO, color: Colors.Text.Neutral.Subdued }}>
          {clock(phase.at)}
        </Text>
      )}
    </Flex>
  );
};

export const IncidentHeader = ({ inc, pendingDecisions }: { inc: Incident; pendingDecisions: number }) => {
  const open = isOpen(inc);
  const { list, current } = phases(inc);
  const room = inc.humanWarRoom;
  const accent = inc.severity === "P1" || inc.severity === "P2" ? Colors.Border.Critical.Accent : inc.severity === "P3" ? Colors.Border.Warning.Accent : Colors.Border.Neutral.Default;
  return (
    <Surface style={{ padding: 16, display: "flex", flexDirection: "column", gap: 12, borderTop: `3px solid ${accent}`, minWidth: 0 }}>
      <Flex alignItems="center" gap={12} flexWrap="wrap" style={{ minWidth: 0 }}>
        <SeverityChip severity={inc.severity} />
        <Heading level={3} style={{ minWidth: 0, overflowWrap: "anywhere" }}>
          {inc.title}
        </Heading>
        <Chip size="condensed" style={{ flex: "none", maxWidth: "none" }}>
          <span style={MONO}>{inc.id}</span>
        </Chip>
        {open ? (
          <Flex alignItems="center" gap={8}>
            <LiveMark />
            <Elapsed from={inc.declaredAt} style={{ fontSize: 22, fontWeight: 700 }} />
          </Flex>
        ) : (
          <Flex alignItems="center" gap={8}>
            <StatusChip status={inc.status} />
            <Text style={MONO}>{duration((new Date(inc.resolvedAt ?? inc.closedAt ?? inc.declaredAt).getTime() - new Date(inc.declaredAt).getTime()) / 1000)}</Text>
          </Flex>
        )}
        <Flex gap={8} alignItems="center" style={{ marginLeft: "auto", flex: "none" }} flexWrap="wrap">
          {room ? (
            <Chip color={room.open ? "primary" : "neutral"} variant={room.open ? "emphasized" : undefined} aria-label="Human war room" style={{ flex: "none", maxWidth: "none" }}>
              <Chip.Prefix>
                <CallIcon />
              </Chip.Prefix>
              Human war room · {PROVIDER[room.provider]} · {room.open ? `${room.joinedRoles.length} ${room.joinedRoles.length === 1 ? "role" : "roles"} joined · no join link` : "closed"}
            </Chip>
          ) : (
            <Chip color="neutral" style={{ flex: "none", maxWidth: "none" }}>
              No human war room
            </Chip>
          )}
          <Chip aria-label="ITSM incident" style={{ flex: "none", maxWidth: "none" }}>
            <span style={MONO}>{inc.itsm.system === "none" ? "No ITSM" : (inc.itsm.incident ?? `${ITSM[inc.itsm.system]} pending`)}</span>
          </Chip>
        </Flex>
      </Flex>
      <Flex alignItems="center" gap={8} flexWrap="wrap">
        {list.map((p, i) => {
          const state = i < current ? "done" : i === current ? "current" : "next";
          return (
            <React.Fragment key={p.label}>
              {i > 0 && <span aria-hidden style={{ width: 18, borderTop: `2px ${state === "next" ? "dashed" : "solid"} ${state === "next" ? Colors.Border.Neutral.Default : Colors.Border.Success.Accent}` }} />}
              <Step n={i + 1} phase={p} state={state} />
            </React.Fragment>
          );
        })}
        <Text textStyle="small" style={{ marginLeft: "auto", color: Colors.Text.Neutral.Subdued }}>
          Led by <Strong>{agentName(inc.commander)}</Strong> · {inc.agents.length} {inc.agents.length === 1 ? "agent" : "agents"}
          {pendingDecisions > 0 && (
            <span style={{ color: Colors.Text.Warning.Default, fontWeight: 600 }}>
              {" "}
              · {pendingDecisions} human {pendingDecisions === 1 ? "decision" : "decisions"} pending
            </span>
          )}
        </Text>
      </Flex>
    </Surface>
  );
};
