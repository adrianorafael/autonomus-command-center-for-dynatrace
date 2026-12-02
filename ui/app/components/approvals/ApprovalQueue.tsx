/**
 * Left column of the approvals screen: the pending queue (most urgent first) and every decision taken,
 * newest first, with today's counts and the median time to decide. Kept in a lower tone than the decision.
 */
import React from "react";
import { Flex, Grid, Surface } from "@dynatrace/strato-components/layouts";
import { Text } from "@dynatrace/strato-components/typography";
import { Chip, KeyboardShortcut, ProgressBar } from "@dynatrace/strato-components/content";
import { CheckmarkIcon, ClockIcon, XmarkIcon } from "@dynatrace/strato-icons";
import Colors from "@dynatrace/strato-design-tokens/colors";
import { LevelChip, SeverityChip, Subtle } from "../ui";
import { Card } from "../incident/Card";
import { duration } from "../format";
import { agentName } from "../../core/agents";
import { ACTION_LABELS } from "../../core/policy";
import type { Approval, Incident } from "../../core/model";
import { Countdown, MONO, useNow } from "../incident/live";
import { ACTION_CATEGORY } from "./decision";

export const decidedAt = (a: Approval) => a.decidedAt ?? a.expiresAt;

const hhmm = (iso: string) => new Date(iso).toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit", hourCycle: "h23" });

const QueueItem = ({ a, inc, selected, onSelect }: { a: Approval; inc?: Incident; selected: boolean; onSelect: () => void }) => {
  const now = useNow(5000);
  const total = new Date(a.expiresAt).getTime() - new Date(a.requestedAt).getTime();
  const left = Math.max(0, new Date(a.expiresAt).getTime() - now);
  return (
    <Surface
      as="button"
      type="button"
      onClick={onSelect}
      aria-current={selected}
      style={{
        textAlign: "left",
        cursor: "pointer",
        font: "inherit",
        color: "inherit",
        padding: 12,
        display: "flex",
        flexDirection: "column",
        gap: 8,
        width: "100%",
        border: `1px solid ${selected ? Colors.Border.Warning.Accent : Colors.Border.Neutral.Default}`,
        background: selected ? Colors.Background.Container.Warning.Default : undefined,
      }}
    >
      <Flex alignItems="center" gap={8} style={{ width: "100%" }}>
        <span style={{ flex: "none", display: "inline-flex" }}>
          <LevelChip level={a.level} />
        </span>
        <span style={{ flex: "none", display: "inline-flex" }}>{inc ? <SeverityChip severity={inc.severity} /> : <Chip size="condensed">{ACTION_CATEGORY[a.request.action]}</Chip>}</span>
        <Flex alignItems="center" gap={4} style={{ marginLeft: "auto", flex: "none", color: selected ? Colors.Text.Warning.Default : Colors.Text.Neutral.Subdued }}>
          <ClockIcon size="small" />
          <Countdown to={a.expiresAt} style={{ fontWeight: 700 }} />
        </Flex>
      </Flex>
      <Text style={{ fontWeight: 600, overflowWrap: "anywhere" }}>
        {ACTION_LABELS[a.request.action]}: {a.request.target}
      </Text>
      <Subtle>
        {agentName(String(a.request.requestedBy))}
        {a.incidentId ? ` · ${a.incidentId}` : ""}
      </Subtle>
      <ProgressBar value={total > 0 ? Math.round((left / total) * 100) : 0} max={100} density="condensed" color={selected ? "warning" : "neutral"} aria-label="Time left to decide" />
    </Surface>
  );
};

const DONE_ICON: Record<Exclude<Approval["status"], "pending">, React.ReactNode> = {
  approved: <CheckmarkIcon size="small" style={{ color: Colors.Text.Success.Default }} />,
  rejected: <XmarkIcon size="small" style={{ color: Colors.Text.Critical.Default }} />,
  expired: <ClockIcon size="small" style={{ color: Colors.Text.Neutral.Subdued }} />,
};

function doneLine(a: Approval): string {
  if (a.status === "approved") return `Approved by ${a.decidedBy ?? "—"}`;
  if (a.status === "rejected") return `Rejected by ${a.decidedBy ?? "—"}${a.comment ? `: “${a.comment}”` : ""}`;
  return a.comment ?? "Expired without an answer; nothing was executed";
}

export const PendingQueue = ({
  pending,
  incidents,
  selectedId,
  onSelect,
}: {
  pending: Approval[];
  incidents: Incident[];
  selectedId?: string;
  onSelect: (id: string) => void;
}) => (
  <Card title={`Pending · ${pending.length}`} icon={<ClockIcon />} meta={<Subtle>most urgent first</Subtle>}>
    <Flex flexDirection="column" gap={8}>
      {pending.map((a) => (
        <QueueItem key={a.id} a={a} inc={incidents.find((i) => i.id === a.incidentId)} selected={a.id === selectedId} onSelect={() => onSelect(a.id)} />
      ))}
      {pending.length === 0 && <Subtle>Nothing waits for you. Agents act alone only where the autonomy policy allows it (L3).</Subtle>}
    </Flex>
  </Card>
);

export const DecidedList = ({ decided, selectedId, onSelect }: { decided: Approval[]; selectedId?: string; onSelect: (id: string) => void }) => {
  const today = new Date().toDateString();
  const todays = decided.filter((a) => new Date(decidedAt(a)).toDateString() === today);
  const count = (s: Approval["status"]) => todays.filter((a) => a.status === s).length;
  const times = decided
    .filter((a) => a.decidedAt && a.status !== "expired")
    .map((a) => (new Date(a.decidedAt!).getTime() - new Date(a.requestedAt).getTime()) / 1000)
    .sort((x, y) => x - y);
  const median = times.length ? times[Math.floor((times.length - 1) / 2)] : undefined;
  return (
    <Card title={`Decided · ${decided.length}`} icon={<CheckmarkIcon />} meta={median !== undefined ? <Subtle>median {duration(median)}</Subtle> : undefined} style={{ flex: 1 }}>
      <Flex flexDirection="column" gap={4} aria-label="Decided today">
        <Subtle>Today</Subtle>
        <Grid gridTemplateColumns="repeat(3, minmax(0, 1fr))" gap={8}>
          {(
            [
              ["approved", <CheckmarkIcon key="i" size="small" />, Colors.Text.Success.Default],
              ["rejected", <XmarkIcon key="i" size="small" />, Colors.Text.Critical.Default],
              ["expired", <ClockIcon key="i" size="small" />, Colors.Text.Neutral.Subdued],
            ] as const
          ).map(([st, icon, color]) => (
            <Flex key={st} alignItems="center" gap={4} style={{ color, minWidth: 0 }}>
              {icon}
              <Text style={{ fontWeight: 700, color: "inherit", fontVariantNumeric: "tabular-nums" }}>{count(st)}</Text>
              <Subtle>{st}</Subtle>
            </Flex>
          ))}
        </Grid>
      </Flex>
      <Flex flexDirection="column" gap={8} style={{ maxHeight: 360, overflowY: "auto" }}>
        {decided.map((a) => (
          <Surface
            as="button"
            key={a.id}
            type="button"
            onClick={() => onSelect(a.id)}
            aria-current={a.id === selectedId}
            elevation="flat"
            style={{
              display: "grid",
              gridTemplateColumns: "18px minmax(0, 1fr) auto",
              gap: 8,
              alignItems: "start",
              textAlign: "left",
              border: `1px solid ${a.id === selectedId ? Colors.Border.Neutral.Accent : Colors.Border.Neutral.Default}`,
              width: "100%",
              padding: 12,
              font: "inherit",
              color: "inherit",
              cursor: "pointer",
            }}
          >
            <span style={{ marginTop: 2 }}>{DONE_ICON[a.status as Exclude<Approval["status"], "pending">]}</span>
            <span style={{ minWidth: 0 }}>
              <Text style={{ fontWeight: 600, display: "block", overflowWrap: "anywhere" }}>
                {ACTION_LABELS[a.request.action]}: {a.request.target}
              </Text>
              <Subtle>{doneLine(a)}</Subtle>
            </span>
            <Text textStyle="small" style={{ ...MONO, color: Colors.Text.Neutral.Subdued }}>
              {new Date(decidedAt(a)).toDateString() === today ? hhmm(decidedAt(a)) : new Date(decidedAt(a)).toLocaleDateString(undefined, { month: "short", day: "numeric" })}
            </Text>
          </Surface>
        ))}
        {decided.length === 0 && <Subtle>No decision recorded yet.</Subtle>}
      </Flex>
      <Flex gap={8} alignItems="center" flexWrap="wrap" style={{ marginTop: "auto", color: Colors.Text.Neutral.Subdued }}>
        <KeyboardShortcut keys="J" />
        <KeyboardShortcut keys="K" />
        <Subtle>move</Subtle>
        <KeyboardShortcut keys="A" />
        <Subtle>approve</Subtle>
        <KeyboardShortcut keys="R" />
        <Subtle>reject</Subtle>
      </Flex>
    </Card>
  );
};
