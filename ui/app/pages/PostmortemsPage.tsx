/**
 * Post-mortems — "What did we learn, and what are we changing?"
 * Blameless by construction: roles, never names. Reading order follows a document (Gestalt continuity):
 * summary → impact → timeline → cause → learnings → actions → suggested business events.
 */
import React from "react";
import { useNavigate, useParams } from "react-router-dom";
import { PageLayout, Flex, Grid, Surface } from "@dynatrace/strato-components/layouts";
import { Heading, Paragraph, Text, Strong } from "@dynatrace/strato-components/typography";
import { DataTable, type DataTableColumnDef } from "@dynatrace/strato-components/tables";
import { Chip, MessageContainer } from "@dynatrace/strato-components/content";
import { Button } from "@dynatrace/strato-components/buttons";
import { ArrowLeftIcon } from "@dynatrace/strato-icons";
import Colors from "@dynatrace/strato-design-tokens/colors";
import { useAcc } from "../data/AccContext";
import { LevelChip, PageTitle, Panel, Subtle, AiMark } from "../components/ui";
import { clock, dateTime, duration, num } from "../components/format";
import type { Postmortem } from "../core/model";

const STATUS = { draft: "neutral", "in-review": "warning", published: "success" } as const;

const columns: DataTableColumnDef<Postmortem>[] = [
  { id: "status", header: "Status", accessor: "status", width: 110, cell: ({ rowData }) => <Chip size="condensed" color={STATUS[rowData.status]}>{rowData.status}</Chip> },
  { id: "title", header: "Post-mortem", accessor: "title", width: "content" },
  { id: "incident", header: "Incident", accessor: "incidentId", width: 200 },
  { id: "actions", header: "Open actions", accessor: (p: Postmortem) => p.actions.filter((a) => a.status === "open").length, width: 120 },
  { id: "created", header: "Drafted", accessor: "createdAt", width: 140, cell: ({ rowData }) => <Text>{dateTime(rowData.createdAt)}</Text> },
];

export const PostmortemsPage = () => {
  const { postmortems, loading } = useAcc();
  const navigate = useNavigate();
  return (
    <PageLayout.Content>
      <Flex flexDirection="column" padding={24} gap={16}>
        <PageTitle title="Post-mortems" subtitle="Drafted by the Post-mortem Agent when an incident is resolved. People review and publish; corrective actions become ITSM problem tasks." />
        <DataTable data={postmortems} columns={columns} rowId={(r) => r.id} loading={loading} fullWidth sortable interactiveRows onActiveRowChange={(rid: string | null) => rid && navigate(`/postmortems/${rid}`)}>
          <DataTable.EmptyState>No post-mortem yet. One is drafted after each resolved incident.</DataTable.EmptyState>
        </DataTable>
      </Flex>
    </PageLayout.Content>
  );
};

const List = ({ items, tone }: { items: string[]; tone?: string }) => (
  <Flex flexDirection="column" gap={4}>
    {items.length === 0 ? <Subtle>—</Subtle> : items.map((t) => <Text key={t} textStyle="small" style={{ color: tone }}>• {t}</Text>)}
  </Flex>
);

export const PostmortemDoc = () => {
  const { id } = useParams();
  const { postmortems } = useAcc();
  const navigate = useNavigate();
  const pm = postmortems.find((p) => p.id === id);
  if (!pm) {
    return (
      <PageLayout.Content>
        <Flex padding={24} flexDirection="column" gap={12}>
          <Heading level={3}>Post-mortem not found</Heading>
          <Button onClick={() => navigate("/postmortems")}>Back</Button>
        </Flex>
      </PageLayout.Content>
    );
  }
  return (
    <PageLayout.Content>
      <Flex flexDirection="column" padding={24} gap={16}>
        <Button onClick={() => navigate("/postmortems")} style={{ alignSelf: "flex-start" }}>
          <Button.Prefix>
            <ArrowLeftIcon />
          </Button.Prefix>
          Post-mortems
        </Button>
        <Grid gridTemplateColumns="minmax(0, 2.2fr) minmax(280px, 1fr)" gap={16}>
          <Surface style={{ padding: 28, display: "flex", flexDirection: "column", gap: 16 }}>
            <Flex flexDirection="column" gap={4}>
              <Subtle>Blameless post-mortem · {dateTime(pm.createdAt)} · {pm.incidentId}</Subtle>
              <Heading level={2}>{pm.title}</Heading>
              <Flex gap={6}>
                <Chip size="condensed" color={STATUS[pm.status]}>{pm.status}</Chip>
                <Chip size="condensed">drafted by the Post-mortem Agent</Chip>
              </Flex>
            </Flex>
            <MessageContainer variant="primary">
              <MessageContainer.Description>This document describes systems and decisions, not people. Roles replace names.</MessageContainer.Description>
            </MessageContainer>
            <Paragraph>
              <AiMark>Summary (drafted with Dynatrace Intelligence). </AiMark>
              {pm.summary}
            </Paragraph>
            <Grid gridTemplateColumns="minmax(0, 1.2fr) minmax(0, 1fr)" gap={24}>
              <Flex flexDirection="column" gap={6}>
                <Heading level={5}>Timeline</Heading>
                {pm.timeline.map((t) => (
                  <Flex key={t.at + t.text} gap={12} style={{ borderLeft: `3px solid ${t.key ? Colors.Border.Warning.Accent : Colors.Border.Neutral.Default}`, paddingLeft: 10 }}>
                    <Text textStyle="small" style={{ minWidth: 64, fontVariantNumeric: "tabular-nums", color: Colors.Text.Neutral.Subdued }}>{clock(t.at)}</Text>
                    <Text textStyle="small" style={{ fontWeight: t.key ? 600 : 400 }}>{t.text}</Text>
                  </Flex>
                ))}
              </Flex>
              <Flex flexDirection="column" gap={8}>
                <Heading level={5}>Cause and contributing factors</Heading>
                <Text textStyle="small"><Strong>Trigger: </Strong>{pm.trigger}</Text>
                <Text textStyle="small"><Strong>Root cause: </Strong>{pm.rootCause}</Text>
                <Strong>Factors</Strong>
                <List items={pm.factors} />
              </Flex>
            </Grid>
            <Grid gridTemplateColumns="repeat(3, minmax(0, 1fr))" gap={12}>
              <Surface style={{ padding: 12 }}><Text style={{ color: Colors.Text.Success.Default, fontWeight: 600 }}>What went well</Text><List items={pm.wentWell} /></Surface>
              <Surface style={{ padding: 12 }}><Text style={{ color: Colors.Text.Critical.Default, fontWeight: 600 }}>What went wrong</Text><List items={pm.wentWrong} /></Surface>
              <Surface style={{ padding: 12 }}><Text style={{ color: Colors.Text.Warning.Default, fontWeight: 600 }}>Where we got lucky</Text><List items={pm.lucky} /></Surface>
            </Grid>
            <Flex flexDirection="column" gap={6}>
              <Heading level={5}>Corrective actions</Heading>
              <DataTable data={pm.actions} rowId={(r) => r.text} fullWidth columns={[
                { id: "text", header: "Action", accessor: "text", width: "content" },
                { id: "owner", header: "Owner", accessor: "ownerRole", width: 160 },
                { id: "due", header: "Due", accessor: "due", width: 110 },
                { id: "ref", header: "Record", accessor: (a) => a.ref ?? "—", width: 150 },
              ]}>
                <DataTable.EmptyState>No action listed yet.</DataTable.EmptyState>
              </DataTable>
            </Flex>
          </Surface>
          <Flex flexDirection="column" gap={16}>
            <Panel title="Business impact" question={pm.impact.source === "bizevents" ? "Measured from business events." : "Estimated: no business event measures it."}>
              <Text style={{ fontSize: 28, fontWeight: 600 }}>{pm.impact.revenueAtRisk ? pm.impact.revenueAtRisk.toLocaleString("en-US") : num(pm.impact.affectedUsers)}</Text>
              <Subtle>{pm.impact.revenueAtRisk ? "revenue at risk (scenario currency)" : "users affected"}</Subtle>
              <Text textStyle="small">Sessions affected: {num(pm.impact.affectedSessions)}</Text>
              <Text textStyle="small">Time to detect: {duration(pm.timeToDetectSec)}</Text>
              <Text textStyle="small">Time to mitigate: {duration(pm.timeToMitigateSec)}</Text>
              <Text textStyle="small">Human decisions: {pm.humanDecisions}</Text>
            </Panel>
            <Panel title="Suggested business events" question="Measure next time what we had to estimate this time." actions={<LevelChip level="L1" />}>
              <Flex flexDirection="column" gap={12}>
                {pm.suggestedBizevents.map((b) => (
                  <Surface key={b.name} style={{ padding: 10, display: "flex", flexDirection: "column", gap: 4 }}>
                    <Text style={{ fontFamily: "monospace", fontWeight: 600 }}>{b.name}</Text>
                    <Text textStyle="small">{b.why}</Text>
                    <Subtle>Source: {b.source}</Subtle>
                  </Surface>
                ))}
                {pm.suggestedBizevents.length === 0 && <Subtle>Impact was measured; nothing to suggest.</Subtle>}
              </Flex>
            </Panel>
          </Flex>
        </Grid>
      </Flex>
    </PageLayout.Content>
  );
};
