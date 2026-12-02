/**
 * Live incident + agents' war room — "What is happening, what do the agents think, and what do they need from me?"
 * Three columns (Gestalt proximity): who is working (agents), what happened (journal, newest first),
 * what is believed and pending (hypotheses, approvals, impact). Recognition over recall (Nielsen #6):
 * every journal entry names its actor and autonomy level; approvals can be decided in place.
 */
import React, { useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { PageLayout, Flex, Grid, Surface } from "@dynatrace/strato-components/layouts";
import { Heading, Text, Strong } from "@dynatrace/strato-components/typography";
import { Button } from "@dynatrace/strato-components/buttons";
import { Chip, Markdown, ProgressBar } from "@dynatrace/strato-components/content";
import { ToggleButtonGroup } from "@dynatrace/strato-components/forms";
import { showToast } from "@dynatrace/strato-components/notifications";
import { ArrowLeftIcon, CheckmarkIcon, XmarkIcon } from "@dynatrace/strato-icons";
import Colors from "@dynatrace/strato-design-tokens/colors";
import { getCurrentUserDetails } from "@dynatrace-sdk/app-environment";
import { useAcc } from "../data/AccContext";
import { AgentStateIndicator, ConfidenceBar, LevelChip, Panel, SeverityChip, StatusChip, Subtle, AiMark } from "../components/ui";
import { ago, clock, duration, money, num, since } from "../components/format";
import { agentName, isMachineActor } from "../core/agents";
import { ACTION_LABELS } from "../core/policy";
import type { Approval, IncidentStatus, JournalKind } from "../core/model";

const STEPS: IncidentStatus[] = ["declared", "investigating", "mitigating", "monitoring", "resolved"];

export function deciderName(): string {
  try {
    const n = getCurrentUserDetails().name;
    return n && !n.startsWith("dt.missing") ? n : "Reviewer (preview)";
  } catch {
    return "Reviewer (preview)";
  }
}

const KIND_COLOR: Partial<Record<JournalKind, string>> = {
  decision: Colors.Border.Warning.Accent,
  approval: Colors.Border.Warning.Accent,
  hypothesis: Colors.Charts.Categorical.Color08.Default,
  agent: Colors.Charts.Categorical.Color08.Default,
  signal: Colors.Border.Critical.Accent,
  action: Colors.Border.Success.Accent,
  itsm: Colors.Border.Primary.Accent,
  comms: Colors.Border.Neutral.Accent,
};

export const ApprovalCard = ({ a, compact = false }: { a: Approval; compact?: boolean }) => {
  const { decide } = useAcc();
  const [busy, setBusy] = useState(false);
  const left = Math.max(0, (new Date(a.expiresAt).getTime() - Date.now()) / 1000);
  const act = async (d: "approved" | "rejected") => {
    setBusy(true);
    try {
      await decide(a.id, d, deciderName());
      showToast({ type: d === "approved" ? "success" : "info", title: d === "approved" ? "Approved" : "Rejected", message: `${ACTION_LABELS[a.request.action]} · ${a.request.target}` });
    } catch (e) {
      showToast({ type: "critical", title: "Decision not recorded", message: e instanceof Error ? e.message : String(e) });
    } finally {
      setBusy(false);
    }
  };
  return (
    <Surface style={{ padding: 14, display: "flex", flexDirection: "column", gap: 8, borderLeft: `4px solid ${Colors.Border.Warning.Accent}` }}>
      <Flex justifyContent="space-between" alignItems="center" gap={8}>
        <Flex gap={6} alignItems="center">
          <LevelChip level="L2" />
          <Chip size="condensed" color={a.risk === "high" ? "critical" : a.risk === "medium" ? "warning" : "neutral"}>
            {a.risk} risk
          </Chip>
        </Flex>
        <Text textStyle="small" style={{ color: left < 600 ? Colors.Text.Critical.Default : Colors.Text.Neutral.Subdued }}>
          expires in {duration(left)}
        </Text>
      </Flex>
      <Strong>
        {ACTION_LABELS[a.request.action]}: {a.request.target}
      </Strong>
      {!compact && <Text textStyle="small">{a.request.reason}</Text>}
      <Subtle>
        Asked by {agentName(String(a.request.requestedBy))} · approver: {a.approverRole} · {a.request.environment}
        {typeof a.request.confidence === "number" ? ` · confidence ${Math.round(a.request.confidence * 100)}%` : ""}
      </Subtle>
      <Flex gap={8}>
        <Button variant="emphasized" color="primary" disabled={busy} onClick={() => void act("approved")}>
          <Button.Prefix>
            <CheckmarkIcon />
          </Button.Prefix>
          Approve
        </Button>
        <Button disabled={busy} onClick={() => void act("rejected")}>
          <Button.Prefix>
            <XmarkIcon />
          </Button.Prefix>
          Reject
        </Button>
      </Flex>
    </Surface>
  );
};

export const IncidentPage = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const { incidents, approvals, loading } = useAcc();
  const [filter, setFilter] = useState<"all" | "agents" | "people">("all");
  const inc = incidents.find((i) => i.id === id);
  if (!inc) {
    return (
      <PageLayout.Content>
        <Flex flexDirection="column" padding={24} gap={12}>
          <Heading level={3}>{loading ? "Loading incident…" : "Incident not found"}</Heading>
          <Button onClick={() => navigate("/incidents")}>Back to incidents</Button>
        </Flex>
      </PageLayout.Content>
    );
  }
  const pending = approvals.filter((a) => a.incidentId === inc.id && a.status === "pending");
  const journal = [...inc.journal]
    .filter((e) => filter === "all" || (filter === "people" ? !isMachineActor(e.actor) : isMachineActor(e.actor)))
    .reverse();
  const stepIdx = Math.max(0, STEPS.indexOf(inc.status === "closed" ? "resolved" : inc.status));

  return (
    <PageLayout.Content>
      <Flex flexDirection="column" padding={24} gap={16}>
        <Flex flexDirection="column" gap={8}>
          <Button variant="default" onClick={() => navigate("/incidents")} style={{ alignSelf: "flex-start" }}>
            <Button.Prefix>
              <ArrowLeftIcon />
            </Button.Prefix>
            Incidents
          </Button>
          <Flex gap={8} alignItems="center" flexWrap="wrap">
            <SeverityChip severity={inc.severity} />
            <StatusChip status={inc.status} />
            <Chip size="condensed">{inc.lens} lens</Chip>
            {inc.major && (
              <Chip size="condensed" color="critical">
                Major incident
              </Chip>
            )}
            <Subtle>
              {inc.id} · problem {inc.displayId ?? "—"} · {inc.itsm.system !== "none" ? `${inc.itsm.system} ${inc.itsm.incident ?? "(pending)"}` : "no ITSM"}
            </Subtle>
          </Flex>
          <Heading level={2}>{inc.title}</Heading>
        </Flex>

        <Grid gridTemplateColumns="repeat(4, minmax(0, 1fr))" gap={12}>
          <Surface style={{ padding: 14, display: "flex", flexDirection: "column", gap: 2 }}>
            <Subtle>Since declared</Subtle>
            <Text style={{ fontSize: 26, fontWeight: 600, fontVariantNumeric: "tabular-nums" }}>{duration(since(inc.declaredAt))}</Text>
            <Subtle>declared {clock(inc.declaredAt)}</Subtle>
          </Surface>
          <Surface style={{ padding: 14, display: "flex", flexDirection: "column", gap: 2 }}>
            <Subtle>Detection to declaration</Subtle>
            <Text style={{ fontSize: 26, fontWeight: 600 }}>{inc.detectedAt ? duration((new Date(inc.declaredAt).getTime() - new Date(inc.detectedAt).getTime()) / 1000) : "—"}</Text>
            <Subtle>detected {clock(inc.detectedAt)}</Subtle>
          </Surface>
          <Surface style={{ padding: 14, display: "flex", flexDirection: "column", gap: 2 }}>
            <Subtle>Business impact {inc.impact?.source === "estimate" ? "(estimated)" : inc.impact?.source === "bizevents" ? "(business events)" : ""}</Subtle>
            <Text style={{ fontSize: 26, fontWeight: 600, color: inc.impact?.revenueAtRisk ? Colors.Text.Critical.Default : undefined }}>
              {inc.impact?.revenueAtRisk ? money(inc.impact.revenueAtRisk) : "—"}
            </Text>
            <Subtle>
              {num(inc.impact?.ordersAtRisk)} orders · {num(inc.impact?.affectedUsers)} users
            </Subtle>
          </Surface>
          <Surface style={{ padding: 14, display: "flex", flexDirection: "column", gap: 6 }}>
            <Subtle>Progress</Subtle>
            <ProgressBar value={stepIdx + 1} max={STEPS.length} density="condensed" aria-label={`Step ${stepIdx + 1} of ${STEPS.length}`} />
            <Text textStyle="small">{STEPS.map((s, i) => (i === stepIdx ? `[${s}]` : s)).join(" → ")}</Text>
          </Surface>
        </Grid>

        <Grid gridTemplateColumns="minmax(220px, 0.8fr) minmax(0, 2fr) minmax(280px, 1.1fr)" gap={16}>
          <Flex flexDirection="column" gap={16}>
            <Panel title="Agents on this incident" question="Who is working, who is waiting?">
              <Flex flexDirection="column" gap={12}>
                {inc.agents.map((a) => (
                  <Flex key={String(a.id)} flexDirection="column" gap={2}>
                    <Strong>{agentName(String(a.id))}</Strong>
                    <AgentStateIndicator state={a.state} />
                    {a.note && <Subtle>{a.note}</Subtle>}
                  </Flex>
                ))}
              </Flex>
            </Panel>
            <Panel title="Human war room" question="Do people need to talk?">
              {inc.humanWarRoom ? (
                <Flex flexDirection="column" gap={4}>
                  <Text>
                    {inc.humanWarRoom.open ? "Open" : "Closed"} in {inc.humanWarRoom.provider}
                  </Text>
                  <Subtle>Joined: {inc.humanWarRoom.joinedRoles.join(", ") || "nobody yet"}</Subtle>
                  <Subtle>The transcript feeds the post-mortem (premise P6).</Subtle>
                </Flex>
              ) : (
                <Subtle>Not opened. The Incident Commander opens it for major incidents.</Subtle>
              )}
            </Panel>
          </Flex>

          <Panel
            title="Agents' war room"
            question="Everything agents and people did, newest first."
            actions={
              <ToggleButtonGroup value={filter} onChange={(v: string) => setFilter(v as typeof filter)}>
                <ToggleButtonGroup.Item value="all">All</ToggleButtonGroup.Item>
                <ToggleButtonGroup.Item value="agents">Agents</ToggleButtonGroup.Item>
                <ToggleButtonGroup.Item value="people">People</ToggleButtonGroup.Item>
              </ToggleButtonGroup>
            }
          >
            <Flex flexDirection="column" gap={0}>
              {journal.map((e) => (
                <Flex key={e.id} gap={12} style={{ borderLeft: `3px solid ${KIND_COLOR[e.kind] ?? Colors.Border.Neutral.Default}`, padding: "8px 0 8px 12px" }}>
                  <Text textStyle="small" style={{ minWidth: 64, fontVariantNumeric: "tabular-nums", color: Colors.Text.Neutral.Subdued }}>
                    {clock(e.at)}
                  </Text>
                  <Flex flexDirection="column" gap={2} style={{ minWidth: 0 }}>
                    <Flex gap={6} alignItems="center" flexWrap="wrap">
                      <Strong>{agentName(e.actor)}</Strong>
                      {e.level && <LevelChip level={e.level} />}
                      <Subtle>{e.kind}</Subtle>
                      {e.ref && <Subtle>· {e.ref}</Subtle>}
                    </Flex>
                    {e.kind === "comms" && isMachineActor(e.actor) && e.text.length > 160 ? <Markdown>{e.text}</Markdown> : <Text>{e.text}</Text>}
                    {typeof e.confidence === "number" && <Subtle>confidence {Math.round(e.confidence * 100)}%</Subtle>}
                  </Flex>
                </Flex>
              ))}
              {journal.length === 0 && <Subtle>Nothing recorded for this filter.</Subtle>}
            </Flex>
          </Panel>

          <Flex flexDirection="column" gap={16}>
            {pending.length > 0 && (
              <Panel title={`Waiting for you (${pending.length})`} question="Actions the policy will not take without a person.">
                <Flex flexDirection="column" gap={12}>
                  {pending.map((a) => (
                    <ApprovalCard key={a.id} a={a} compact />
                  ))}
                </Flex>
              </Panel>
            )}
            <Panel title="Hypotheses" question="What do the agents believe, and how sure are they?">
              <Flex flexDirection="column" gap={12}>
                {[...inc.hypotheses]
                  .sort((a, b) => b.confidence - a.confidence)
                  .map((h) => (
                    <Flex key={h.id} flexDirection="column" gap={4} style={{ opacity: h.status === "discarded" ? 0.6 : 1 }}>
                      <Flex gap={6} alignItems="center">
                        <Chip size="condensed" color={h.status === "confirmed" ? "success" : h.status === "discarded" ? "neutral" : "warning"}>
                          {h.status}
                        </Chip>
                        <Subtle>{agentName(String(h.agent))}</Subtle>
                      </Flex>
                      <Text textStyle="small">{h.status === "confirmed" ? <AiMark>{h.text}</AiMark> : h.text}</Text>
                      <ConfidenceBar value={h.confidence} />
                      {h.evidence.slice(0, 3).map((ev) => (
                        <Subtle key={ev}>• {ev}</Subtle>
                      ))}
                    </Flex>
                  ))}
                {inc.hypotheses.length === 0 && <Subtle>No hypothesis yet. The SRE Agent reports within minutes.</Subtle>}
              </Flex>
            </Panel>
            <Panel title="Official records" question="Where is this registered? ACC is not the ITSM.">
              <Flex flexDirection="column" gap={4}>
                <Text textStyle="small">Incident: {inc.itsm.incident ?? "pending"}</Text>
                <Text textStyle="small">Problem: {inc.itsm.problem ?? "—"}</Text>
                <Text textStyle="small">Changes: {inc.itsm.changes?.join(", ") || "—"}</Text>
                <Subtle>Last sync {ago(inc.itsm.lastSyncAt)}</Subtle>
              </Flex>
            </Panel>
          </Flex>
        </Grid>
      </Flex>
    </PageLayout.Content>
  );
};
