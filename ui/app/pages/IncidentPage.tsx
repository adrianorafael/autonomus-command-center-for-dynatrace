/**
 * Live incident + agents' war room — "What is happening, what do the agents think, and what do they need from me?"
 * Focal point: the agents' war room in the centre (the journal as a crisis bridge, oldest first). Summary on the left
 * (impact, entities, people, ITSM records) and decisions on the right (hypotheses, actions with in-place approval)
 * support it without competing. Only the live clock, the current phase and the working agents move.
 */
import React from "react";
import { useNavigate, useParams } from "react-router-dom";
import { PageLayout, Flex, Grid, Surface } from "@dynatrace/strato-components/layouts";
import { Heading, Strong, Text } from "@dynatrace/strato-components/typography";
import { Button } from "@dynatrace/strato-components/buttons";
import { Chip } from "@dynatrace/strato-components/content";
import { ArrowLeftIcon, CheckmarkIcon, XmarkIcon } from "@dynatrace/strato-icons";
import Colors from "@dynatrace/strato-design-tokens/colors";
import { useAcc } from "../data/AccContext";
import { LevelChip, Subtle } from "../components/ui";
import { duration } from "../components/format";
import { agentName } from "../core/agents";
import { ACTION_LABELS } from "../core/policy";
import type { Approval } from "../core/model";
import { deciderName, useDecision } from "../components/approvals/decision";
import { IncidentHeader } from "../components/incident/IncidentHeader";
import { WarRoomFeed } from "../components/incident/WarRoomFeed";
import { ActionsPanel, EntitiesPanel, HypothesesPanel, ImpactPanel, ItsmPanel } from "../components/incident/SidePanels";

export { deciderName };

/** Approval card with in-place Approve / Reject. Kept for screens that list approvals as cards. */
export const ApprovalCard = ({ a, compact = false }: { a: Approval; compact?: boolean }) => {
  const { busy, act } = useDecision(a);
  const left = Math.max(0, (new Date(a.expiresAt).getTime() - Date.now()) / 1000);
  return (
    <Surface style={{ padding: 14, display: "flex", flexDirection: "column", gap: 8, borderLeft: `4px solid ${Colors.Border.Warning.Accent}` }}>
      <Flex justifyContent="space-between" alignItems="center" gap={8}>
        <Flex gap={6} alignItems="center">
          <LevelChip level={a.level} />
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
  const inc = incidents.find((i) => i.id === id);
  if (!inc) {
    return (
      <PageLayout.Content>
        <Flex flexDirection="column" padding={24} gap={12}>
          <Heading level={3}>{loading ? "Loading incident…" : "Incident not found"}</Heading>
          <Button onClick={() => navigate("/incidents")} style={{ alignSelf: "flex-start" }}>
            Back to incidents
          </Button>
        </Flex>
      </PageLayout.Content>
    );
  }
  const pending = approvals.filter((a) => a.incidentId === inc.id && a.status === "pending");

  return (
    <PageLayout.Content>
      <Flex flexDirection="column" padding={16} gap={16} style={{ minWidth: 0 }}>
        <Button variant="default" size="condensed" onClick={() => navigate("/incidents")} style={{ alignSelf: "flex-start" }}>
          <Button.Prefix>
            <ArrowLeftIcon />
          </Button.Prefix>
          Incidents
        </Button>
        <IncidentHeader inc={inc} pendingDecisions={pending.length} />
        <Grid gridTemplateColumns="minmax(232px, 296px) minmax(0, 1fr) minmax(280px, 372px)" gap={16} style={{ alignItems: "start" }}>
          <Flex flexDirection="column" gap={16} style={{ minWidth: 0 }}>
            <ImpactPanel inc={inc} />
            <EntitiesPanel inc={inc} pending={pending} />
            <ItsmPanel inc={inc} />
          </Flex>
          <WarRoomFeed inc={inc} />
          <Flex flexDirection="column" gap={16} style={{ minWidth: 0 }}>
            <HypothesesPanel inc={inc} />
            <ActionsPanel inc={inc} approvals={approvals} />
          </Flex>
        </Grid>
      </Flex>
    </PageLayout.Content>
  );
};
