/**
 * Right column of the approvals screen: the incident behind the request, who may approve, and the audit trail of
 * this approval (journal entries that reference it). Lower tone than the decision in the centre.
 */
import React from "react";
import { Link as RouterLink } from "react-router-dom";
import { Flex } from "@dynatrace/strato-components/layouts";
import { Link, Strong, Text } from "@dynatrace/strato-components/typography";
import { AccountIcon, ArrowRightIcon, HistoryIcon, LockIcon, TimelineEventIcon } from "@dynatrace/strato-icons";
import Colors from "@dynatrace/strato-design-tokens/colors";
import { SeverityChip, StatusChip, Subtle } from "../ui";
import { Card, NUM } from "../incident/Card";
import { clock, money, num } from "../format";
import { agentName } from "../../core/agents";
import type { Approval, Incident, JournalEntry } from "../../core/model";
import { Elapsed, LiveMark, MONO, isOpen } from "../incident/live";
import { deciderName } from "./decision";

export const IncidentSummary = ({ inc, incidentId }: { inc?: Incident; incidentId?: string }) => {
  if (!incidentId) {
    return (
      <Card title="Incident" icon={<TimelineEventIcon />}>
        <Subtle>This request is not linked to an incident.</Subtle>
      </Card>
    );
  }
  if (!inc) {
    return (
      <Card title="Incident" icon={<TimelineEventIcon />}>
        <Subtle>{incidentId} is not in ACC any more.</Subtle>
      </Card>
    );
  }
  const open = isOpen(inc);
  return (
    <Card
      title="Incident"
      icon={<TimelineEventIcon />}
      meta={
        open ? (
          <Flex alignItems="center" gap={8}>
            <LiveMark />
            <Elapsed from={inc.declaredAt} style={{ fontWeight: 700 }} />
          </Flex>
        ) : (
          <StatusChip status={inc.status} />
        )
      }
    >
      <Flex alignItems="center" gap={8} flexWrap="wrap">
        <SeverityChip severity={inc.severity} />
        <Text style={{ ...MONO, color: Colors.Text.Primary.Default, fontWeight: 600 }}>{inc.id}</Text>
        {inc.itsm.incident && <Subtle style={{ ...MONO, marginLeft: "auto" }}>{inc.itsm.incident}</Subtle>}
      </Flex>
      <Text style={{ overflowWrap: "anywhere" }}>{inc.title}</Text>
      {inc.impact && inc.impact.source !== "none" && (
        <Flex gap={24} flexWrap="wrap">
          <Flex flexDirection="column">
            <Text style={{ ...NUM, fontSize: 24, lineHeight: "30px", fontWeight: 700, color: Colors.Text.Critical.Default }}>{num(inc.impact.ordersAtRisk)}</Text>
            <Subtle>orders at risk</Subtle>
          </Flex>
          <Flex flexDirection="column">
            <Text style={{ ...NUM, fontSize: 24, lineHeight: "30px", fontWeight: 700, color: Colors.Text.Critical.Default }}>{money(inc.impact.revenueAtRisk)}</Text>
            <Subtle>revenue at risk</Subtle>
          </Flex>
        </Flex>
      )}
      <Link as={RouterLink} to={`/incidents/${inc.id}`} style={{ display: "inline-flex", alignItems: "center", gap: 4, alignSelf: "flex-start" }}>
        Open the war room <ArrowRightIcon size="small" />
      </Link>
    </Card>
  );
};

export const WhoApproves = ({ a }: { a: Approval }) => (
  <Card title="Who can approve" icon={<LockIcon />}>
    <Flex alignItems="flex-start" gap={8}>
      <AccountIcon />
      <Flex flexDirection="column" style={{ minWidth: 0 }}>
        <Strong>{a.approverRole}</Strong>
        <Subtle>Role set by the autonomy policy for this action in {a.request.environment}.</Subtle>
      </Flex>
    </Flex>
    <Subtle>
      You are signed in as {deciderName()}. The decision is recorded under this name; this version does not check the approver role.
    </Subtle>
  </Card>
);

/** Audit trail: every journal entry that references the approval, then "waiting" while it is pending. */
export const AuditTrail = ({ a, inc }: { a: Approval; inc?: Incident }) => {
  const entries: JournalEntry[] = (inc?.journal ?? []).filter((e) => e.ref === a.id);
  const rows: { at?: string; who: string; text: string; tone?: string }[] = entries.map((e) => ({ at: e.at, who: agentName(e.actor), text: e.text }));
  if (rows.length === 0) rows.push({ at: a.requestedAt, who: agentName(String(a.request.requestedBy)), text: "Requested through the Action Gateway." });
  if (a.status === "pending") rows.push({ who: "", text: "Waiting for the decision", tone: Colors.Text.Warning.Default });
  return (
    <Card title="Audit trail" icon={<HistoryIcon />} meta={<Subtle>append-only</Subtle>}>
      <Flex flexDirection="column" gap={0}>
        {rows.map((r, i) => (
          <div key={`${r.at ?? "now"}-${i}`} style={{ display: "grid", gridTemplateColumns: "14px 64px minmax(0, 1fr)", gap: 8, alignItems: "start" }}>
            <span style={{ display: "flex", flexDirection: "column", alignItems: "center", alignSelf: "stretch" }}>
              <span
                style={{
                  width: 10,
                  height: 10,
                  marginTop: 4,
                  borderRadius: "50%",
                  border: `2px solid ${r.tone ?? Colors.Border.Primary.Accent}`,
                  background: r.tone ? r.tone : "transparent",
                  flexShrink: 0,
                }}
              />
              {i < rows.length - 1 && <span style={{ flex: 1, width: 2, background: Colors.Border.Neutral.Default, minHeight: 12 }} />}
            </span>
            <Text textStyle="small" style={{ ...MONO, color: r.tone ?? Colors.Text.Neutral.Default, fontWeight: 600 }}>
              {r.at ? clock(r.at) : "now"}
            </Text>
            <Text textStyle="small" style={{ paddingBottom: 12, overflowWrap: "anywhere", color: r.tone }}>
              {r.who && <Strong>{r.who} </Strong>}
              {r.text}
            </Text>
          </div>
        ))}
      </Flex>
      {!inc && a.incidentId && <Subtle>The incident journal is not available, so only the request is shown.</Subtle>}
    </Card>
  );
};
