/**
 * Agents' war room: the incident journal as a crisis bridge, oldest first so it reads top to bottom.
 * Each entry has its own tag and shape (hypothesis, evidence, discard, decision, action, update); a discard loses
 * contrast without disappearing. Agents that are working right now are shown at the bottom.
 */
import React, { useEffect, useMemo, useRef, useState } from "react";
import { Flex, Surface } from "@dynatrace/strato-components/layouts";
import { Heading, Text, Strong } from "@dynatrace/strato-components/typography";
import { AiLoadingIndicator, Chip, Markdown } from "@dynatrace/strato-components/content";
import {
  AccountIcon,
  ChatIcon,
  ContainerIcon,
  DatabaseIcon,
  AiIcon,
  AgentIcon,
  HistoryIcon,
  LockIcon,
  PlayIcon,
  SecurityIcon,
  WarningIcon,
} from "@dynatrace/strato-icons";
import Colors from "@dynatrace/strato-design-tokens/colors";
import Borders from "@dynatrace/strato-design-tokens/borders";
import { LevelChip } from "../ui";
import { clock } from "../format";
import { agentName, isMachineActor } from "../../core/agents";
import type { Incident, JournalEntry } from "../../core/model";
import { MONO } from "./live";

export type FeedCategory = "hypothesis" | "evidence" | "discard" | "decision" | "action" | "update";

const CATEGORY: Record<FeedCategory, { tag: string; filter: string; color: "neutral" | "primary" | "success" | "warning" | "critical" }> = {
  hypothesis: { tag: "Hypothesis", filter: "Hypotheses", color: "primary" },
  evidence: { tag: "Evidence", filter: "Evidence", color: "success" },
  discard: { tag: "Discarded", filter: "Discards", color: "neutral" },
  decision: { tag: "Decision", filter: "Decisions", color: "warning" },
  action: { tag: "Action", filter: "Actions", color: "success" },
  update: { tag: "Update", filter: "Updates", color: "neutral" },
};
const ORDER: FeedCategory[] = ["hypothesis", "evidence", "discard", "decision", "action", "update"];

/** Category of a journal entry. A hypothesis entry is a discard when the hypothesis it reports was discarded. */
export function categoryOf(e: JournalEntry, inc: Incident): FeedCategory {
  switch (e.kind) {
    case "signal":
      return "evidence";
    case "hypothesis": {
      const h = inc.hypotheses.find((x) => x.agent === e.actor && typeof e.confidence === "number" && Math.abs(x.confidence - e.confidence) < 0.005);
      return h?.status === "discarded" ? "discard" : "hypothesis";
    }
    case "decision":
    case "approval":
      return "decision";
    case "action":
    case "itsm":
    case "comms":
      return "action";
    default:
      return "update";
  }
}

const ACTOR_ICON: Record<string, React.ReactNode> = {
  "kubernetes-agent": <ContainerIcon />,
  "database-agent": <DatabaseIcon />,
  "sre-agent": <AiIcon />,
  "action-gateway": <SecurityIcon />,
  "incident-commander": <AgentIcon />,
};
const KIND_ICON: Record<JournalEntry["kind"], React.ReactNode> = {
  signal: <WarningIcon />,
  hypothesis: <AiIcon />,
  decision: <AccountIcon />,
  approval: <LockIcon />,
  action: <PlayIcon />,
  itsm: <HistoryIcon />,
  comms: <ChatIcon />,
  agent: <AgentIcon />,
};

const Entry = ({ e, cat }: { e: JournalEntry; cat: FeedCategory }) => {
  const c = CATEGORY[cat];
  const highlight = cat === "decision";
  const verdict = cat === "hypothesis" && typeof e.confidence === "number" && e.confidence >= 0.8;
  const border = highlight ? Colors.Border.Warning.Accent : verdict ? Colors.Charts.Categorical.Color08.Default : Colors.Border.Neutral.Default;
  return (
    <div style={{ display: "grid", gridTemplateColumns: "28px minmax(0, 1fr)", gap: 12, opacity: cat === "discard" ? 0.62 : 1 }}>
      <span
        aria-hidden
        style={{
          width: 28,
          height: 28,
          borderRadius: Borders.Radius.Container.Subdued,
          display: "inline-flex",
          alignItems: "center",
          justifyContent: "center",
          background: Colors.Background.Container.Neutral.Default,
          color: verdict ? Colors.Charts.Categorical.Color08.Default : Colors.Text.Neutral.Subdued,
        }}
      >
        {ACTOR_ICON[e.actor] ?? KIND_ICON[e.kind]}
      </span>
      <div
        style={{
          border: `1px solid ${border}`,
          background: highlight ? Colors.Background.Container.Warning.Default : Colors.Background.Container.Neutral.Subdued,
          borderRadius: Borders.Radius.Container.Default,
          padding: 12,
          display: "flex",
          flexDirection: "column",
          gap: 4,
          minWidth: 0,
        }}
      >
        <Flex alignItems="center" gap={8} flexWrap="wrap">
          <Strong>{agentName(e.actor)}</Strong>
          <Chip size="condensed" color={c.color} style={{ flex: "none", maxWidth: "none" }}>
            {e.kind === "approval" ? "Approval" : c.tag}
            {cat === "hypothesis" && typeof e.confidence === "number" ? ` · ${e.confidence.toFixed(2)}` : ""}
          </Chip>
          {e.level && (
            <span style={{ flex: "none", display: "inline-flex" }}>
              <LevelChip level={e.level} />
            </span>
          )}
          {e.ref && (
            <Text textStyle="small" style={{ ...MONO, color: Colors.Text.Neutral.Subdued }}>
              {e.ref}
            </Text>
          )}
          <Text textStyle="small" style={{ ...MONO, marginLeft: "auto", color: Colors.Text.Neutral.Subdued }}>
            {clock(e.at)}
          </Text>
        </Flex>
        {e.kind === "comms" && isMachineActor(e.actor) && e.text.length > 160 ? (
          <div style={{ overflowWrap: "anywhere", minWidth: 0 }}>
            <Markdown>{e.text}</Markdown>
          </div>
        ) : (
          <Text style={{ overflowWrap: "anywhere", color: cat === "discard" ? Colors.Text.Neutral.Subdued : undefined }}>{e.text}</Text>
        )}
      </div>
    </div>
  );
};

const FilterChip = ({ selected, label, n, onSelect }: { selected: boolean; label: string; n: number; onSelect: () => void }) => (
  <Chip
    as="button"
    type="button"
    size="condensed"
    color={selected ? "primary" : "neutral"}
    variant={selected ? "emphasized" : undefined}
    aria-pressed={selected}
    onClick={onSelect}
    style={{ cursor: "pointer", flex: "none", maxWidth: "none" }}
  >
    {label} · {n}
  </Chip>
);

export const WarRoomFeed = ({ inc }: { inc: Incident }) => {
  const [filter, setFilter] = useState<FeedCategory | "all">("all");
  const rows = useMemo(() => inc.journal.map((e) => ({ e, cat: categoryOf(e, inc) })), [inc]);
  const counts = useMemo(() => {
    const c = Object.fromEntries(ORDER.map((k) => [k, 0])) as Record<FeedCategory, number>;
    for (const r of rows) c[r.cat]++;
    return c;
  }, [rows]);
  const shown = filter === "all" ? rows : rows.filter((r) => r.cat === filter);
  const working = inc.agents.filter((a) => a.state === "working");
  const blocked = inc.agents.filter((a) => a.state === "waiting" || a.state === "failed");
  const scroller = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = scroller.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [shown.length, filter]);

  return (
    <Surface style={{ padding: 16, display: "flex", flexDirection: "column", gap: 12, minWidth: 0, minHeight: 0 }}>
      <Flex alignItems="center" gap={8} style={{ minHeight: 24 }}>
        <ChatIcon />
        <Heading level={5}>Agents&apos; war room</Heading>
        <Text textStyle="small" style={{ marginLeft: "auto", color: Colors.Text.Neutral.Subdued }}>
          oldest first
        </Text>
      </Flex>
      <Flex alignItems="center">
        <Flex gap={8} flexWrap="wrap" role="group" aria-label="Filter the war room">
          <FilterChip selected={filter === "all"} onSelect={() => setFilter("all")} label="All" n={rows.length} />
          {ORDER.filter((k) => counts[k] > 0).map((k) => (
            <FilterChip key={k} selected={filter === k} onSelect={() => setFilter(k)} label={CATEGORY[k].filter} n={counts[k]} />
          ))}
        </Flex>
      </Flex>
      <div ref={scroller} style={{ display: "flex", flexDirection: "column", gap: 12, overflowY: "auto", maxHeight: "calc(100vh - 320px)", minHeight: 320, paddingRight: 8 }}>
        {shown.map(({ e, cat }) => (
          <Entry key={e.id} e={e} cat={cat} />
        ))}
        {shown.length === 0 && (
          <Text textStyle="small" style={{ color: Colors.Text.Neutral.Subdued }}>
            Nothing recorded for this filter.
          </Text>
        )}
      </div>
      {working.length + blocked.length > 0 && (
        <Flex flexDirection="column" gap={4}>
          {blocked.map((a) => (
            <Text key={a.id} textStyle="small" style={{ color: a.state === "failed" ? Colors.Text.Critical.Default : Colors.Text.Warning.Default }}>
              {agentName(a.id)} {a.state === "failed" ? "failed" : "is waiting for a person"}
              {a.note ? `: ${a.note}` : ""}
            </Text>
          ))}
          {working.map((a) => (
            <AiLoadingIndicator key={a.id}>
              {agentName(a.id)} is working{a.note ? `: ${a.note}` : "…"}
            </AiLoadingIndicator>
          ))}
        </Flex>
      )}
    </Surface>
  );
};
