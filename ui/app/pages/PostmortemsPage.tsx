/**
 * Post-mortems — "What did we learn, and what are we changing?"
 * Blameless by construction: roles, never names. The document is one reading column (Gestalt continuity):
 * summary → timeline → cause → learnings → actions; business impact stays at the right because it is the
 * first question of whoever opens a post-mortem, and the left rail carries the review state and contents.
 */
import React from "react";
import { useNavigate, useParams } from "react-router-dom";
import {
  PageLayout,
  Flex,
  Grid,
  Surface,
} from "@dynatrace/strato-components/layouts";
import {
  Heading,
  Paragraph,
  Text,
  Strong,
} from "@dynatrace/strato-components/typography";
import {
  DataTable,
  type DataTableColumnDef,
} from "@dynatrace/strato-components/tables";
import { Chip, MessageContainer } from "@dynatrace/strato-components/content";
import { Button } from "@dynatrace/strato-components/buttons";
import {
  AiIcon,
  ArrowLeftIcon,
  ClockIcon,
  DocumentIcon,
  IdeaIcon,
  LinkIcon,
  ListIcon,
  MagnifyingGlassIcon,
  ViewIcon,
  WarningIcon,
} from "@dynatrace/strato-icons";
import Colors from "@dynatrace/strato-design-tokens/colors";
import { useAcc } from "../data/AccContext";
import { PageTitle, SeverityChip, Subtle, AiMark } from "../components/ui";
import { dateTime, duration, money, num } from "../components/format";
import { agentName } from "../core/agents";
import type { Postmortem, PostmortemAction } from "../core/model";
import {
  BizeventCard,
  dueDate,
  Eyebrow,
  FactRow,
  LessonCard,
  NumberedList,
  RailHeading,
  scrollToSection,
  Section,
  Timeline,
} from "../components/postmortem/parts";

const STATUS = {
  draft: "neutral",
  "in-review": "warning",
  published: "success",
} as const;

const columns: DataTableColumnDef<Postmortem>[] = [
  {
    id: "status",
    header: "Status",
    accessor: "status",
    width: 110,
    cell: ({ rowData }) => (
      <DataTable.DefaultCell>
        <Chip size="condensed" color={STATUS[rowData.status]}>
          {rowData.status}
        </Chip>
      </DataTable.DefaultCell>
    ),
  },
  { id: "title", header: "Post-mortem", accessor: "title", width: "content" },
  { id: "incident", header: "Incident", accessor: "incidentId", width: 200 },
  {
    id: "actions",
    header: "Open actions",
    accessor: (p: Postmortem) =>
      p.actions.filter((a) => a.status === "open").length,
    width: 120,
  },
  {
    id: "created",
    header: "Drafted",
    accessor: "createdAt",
    width: 140,
    cell: ({ rowData }) => (
      <DataTable.DefaultCell>
        <Text>{dateTime(rowData.createdAt)}</Text>
      </DataTable.DefaultCell>
    ),
  },
];

export const PostmortemsPage = () => {
  const { postmortems, loading } = useAcc();
  const navigate = useNavigate();
  return (
    <PageLayout.Content>
      <Flex flexDirection="column" padding={24} gap={16}>
        <PageTitle
          title="Post-mortems"
          subtitle="Drafted by the Post-mortem Agent when an incident is resolved. People review and publish; corrective actions are listed in each draft."
        />
        <DataTable
          data={postmortems}
          columns={columns}
          rowId={(r) => r.id}
          loading={loading}
          fullWidth
          sortable
          interactiveRows
          onActiveRowChange={(rid: string | null) =>
            rid && navigate(`/postmortems/${rid}`)
          }
        >
          <DataTable.EmptyState>
            No post-mortem yet. One is drafted after each resolved incident.
          </DataTable.EmptyState>
        </DataTable>
      </Flex>
    </PageLayout.Content>
  );
};

const SECTIONS = [
  { id: "pm-summary", label: "Summary", icon: <DocumentIcon /> },
  { id: "pm-impact", label: "Impact", icon: <WarningIcon /> },
  { id: "pm-timeline", label: "Timeline", icon: <ClockIcon /> },
  {
    id: "pm-cause",
    label: "Root cause and factors",
    icon: <MagnifyingGlassIcon />,
  },
  { id: "pm-learned", label: "What we learned", icon: <IdeaIcon /> },
  { id: "pm-actions", label: "Corrective actions", icon: <ListIcon /> },
  { id: "pm-bizevents", label: "Suggested events", icon: <AiIcon /> },
  { id: "pm-sources", label: "Sources", icon: <LinkIcon /> },
] as const;

const STATUS_TEXT = {
  draft: "Draft",
  "in-review": "In review",
  published: "Published",
} as const;

const actionColumns: DataTableColumnDef<PostmortemAction>[] = [
  {
    id: "text",
    header: "Action",
    accessor: "text",
    width: "1fr",
    minWidth: 200,
    cell: ({ rowData }) => (
      <DataTable.DefaultCell>
        <Text textStyle="small-emphasized">{rowData.text}</Text>
      </DataTable.DefaultCell>
    ),
  },
  { id: "owner", header: "Owner (role)", accessor: "ownerRole", width: 130 },
  {
    id: "due",
    header: "Due",
    accessor: "due",
    width: 72,
    cell: ({ rowData }) => (
      <DataTable.DefaultCell>
        <Text>{dueDate(rowData.due)}</Text>
      </DataTable.DefaultCell>
    ),
  },
  {
    id: "ref",
    header: "Record",
    accessor: (a: PostmortemAction) => a.ref ?? "",
    width: 140,
    cell: ({ rowData }) => (
      <DataTable.DefaultCell>
        {rowData.ref ? (
          <Text
            style={{
              fontFamily: "monospace",
              color: Colors.Text.Primary.Default,
            }}
          >
            {rowData.ref}
          </Text>
        ) : (
          <Subtle>not registered</Subtle>
        )}
      </DataTable.DefaultCell>
    ),
  },
];

const PRB = /\bPRB\d+\b/;

export const PostmortemDoc = () => {
  const { id } = useParams();
  const { postmortems, incidents, config, request } = useAcc();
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
  const inc = incidents.find((i) => i.id === pm.incidentId);
  const problem =
    inc?.itsm.problem ??
    pm.actions.map((a) => a.ref?.match(PRB)?.[0]).find(Boolean);
  const itsmEntries = inc?.journal.filter((e) => e.kind === "itsm").length;
  const impact = pm.impact;
  const headline =
    impact.revenueAtRisk !== undefined
      ? {
          value: money(impact.revenueAtRisk),
          label: pm.demo
            ? "revenue at risk (scenario units, illustrative)"
            : "revenue at risk",
        }
      : impact.affectedUsers !== undefined
        ? { value: num(impact.affectedUsers), label: "users affected" }
        : undefined;
  const sourceChip =
    impact.source === "bizevents" ? (
      <Chip size="condensed" color="success">
        from bizevents
      </Chip>
    ) : impact.source === "estimate" ? (
      <Chip size="condensed" color="warning">
        estimated
      </Chip>
    ) : (
      <Chip size="condensed">not measured</Chip>
    );

  return (
    <PageLayout.Content>
      <Grid
        gridTemplateColumns="minmax(200px, 240px) minmax(0, 1fr) minmax(260px, 320px)"
        gap={16}
        padding={24}
        style={{ alignItems: "start" }}
      >
        {/* Left rail: review state, table of contents, incident facts. */}
        <Surface
          style={{
            padding: 16,
            display: "flex",
            flexDirection: "column",
            gap: 12,
            minWidth: 0,
            position: "sticky",
            top: 0,
          }}
        >
          <Button
            size="condensed"
            variant="default"
            onClick={() => navigate("/postmortems")}
            style={{ alignSelf: "flex-start" }}
          >
            <Button.Prefix>
              <ArrowLeftIcon />
            </Button.Prefix>
            All post-mortems
          </Button>
          <Flex flexDirection="column" gap={8}>
            <span>
              <Chip size="condensed" color={STATUS[pm.status]}>
                <Chip.Prefix>
                  <ViewIcon />
                </Chip.Prefix>
                {STATUS_TEXT[pm.status]}
              </Chip>
            </span>
            <Subtle>
              Drafted by the {agentName(pm.createdBy)} on{" "}
              {dateTime(pm.createdAt)}. People review and publish.
            </Subtle>
          </Flex>
          <nav aria-label="Post-mortem sections">
            <Flex flexDirection="column" gap={2} alignItems="flex-start">
              {SECTIONS.map((s) => {
                const count =
                  s.id === "pm-actions"
                    ? pm.actions.length
                    : s.id === "pm-bizevents"
                      ? pm.suggestedBizevents.length
                      : undefined;
                return (
                  <Button
                    key={s.id}
                    size="condensed"
                    variant="default"
                    onClick={() => scrollToSection(s.id)}
                  >
                    <Button.Prefix>{s.icon}</Button.Prefix>
                    {count !== undefined ? `${s.label} · ${count}` : s.label}
                  </Button>
                );
              })}
            </Flex>
          </nav>
          <Flex
            flexDirection="column"
            gap={8}
            style={{
              borderTop: `1px solid ${Colors.Border.Neutral.Default}`,
              paddingTop: 12,
            }}
          >
            <FactRow label="Incident">
              {inc ? (
                <Button
                  size="condensed"
                  color="primary"
                  onClick={() => navigate(`/incidents/${inc.id}`)}
                  aria-label="Open the incident in ACC"
                  style={{ fontFamily: "monospace" }}
                >
                  {inc.itsm.incident ?? inc.id}
                </Button>
              ) : (
                <span style={{ fontFamily: "monospace" }}>{pm.incidentId}</span>
              )}
            </FactRow>
            <FactRow label="Problem">
              {problem ? (
                <span
                  style={{
                    fontFamily: "monospace",
                    color: Colors.Text.Primary.Default,
                  }}
                >
                  {problem}
                </span>
              ) : (
                "—"
              )}
            </FactRow>
            <FactRow label="Severity">
              {inc ? <SeverityChip severity={inc.severity} /> : "—"}
            </FactRow>
            <FactRow label="Time to detect">
              {duration(pm.timeToDetectSec)}
            </FactRow>
            <FactRow label="Time to mitigate">
              {duration(pm.timeToMitigateSec)}
            </FactRow>
            <FactRow label="Human decisions">{pm.humanDecisions}</FactRow>
          </Flex>
        </Surface>

        {/* The document: one reading column (Nielsen: aesthetic and minimalist design). */}
        <Surface
          style={{
            padding: 24,
            display: "flex",
            flexDirection: "column",
            gap: 24,
            minWidth: 0,
          }}
        >
          <Section id="pm-summary" gap={12}>
            <Eyebrow>
              Post-mortem · blameless ·{" "}
              {new Date(pm.createdAt).toLocaleDateString(undefined, {
                month: "long",
                day: "numeric",
              })}
            </Eyebrow>
            <Heading level={2}>{pm.title}</Heading>
            <MessageContainer variant="primary">
              <MessageContainer.Description>
                This document describes systems and decisions. It does not point
                at people. Roles appear instead of names.
              </MessageContainer.Description>
            </MessageContainer>
            <Paragraph>
              <AiMark>Summary. </AiMark>
              {pm.summary}
            </Paragraph>
          </Section>

          <Grid
            gridTemplateColumns="repeat(auto-fit, minmax(260px, 1fr))"
            gap={24}
          >
            <Section id="pm-timeline">
              <Eyebrow>Timeline</Eyebrow>
              <Timeline items={pm.timeline} />
            </Section>
            <Section id="pm-cause">
              <Eyebrow>Root cause and contributing factors</Eyebrow>
              <Text textStyle="small">
                <Strong>Trigger: </Strong>
                {pm.trigger}
              </Text>
              <Text textStyle="small">
                <Strong>Cause: </Strong>
                {pm.rootCause}
              </Text>
              <Strong>Factors</Strong>
              <NumberedList items={pm.factors} />
            </Section>
          </Grid>

          <Section id="pm-learned">
            <Grid
              gridTemplateColumns="repeat(auto-fit, minmax(160px, 1fr))"
              gap={12}
            >
              <LessonCard
                title="What went well"
                items={pm.wentWell}
                color="success"
              />
              <LessonCard
                title="What went wrong"
                items={pm.wentWrong}
                color="critical"
              />
              <LessonCard
                title="Where we got lucky"
                items={pm.lucky}
                color="warning"
              />
            </Grid>
          </Section>

          <Section id="pm-actions">
            <Eyebrow>Corrective actions</Eyebrow>
            <DataTable
              data={pm.actions}
              rowId={(r) => r.text}
              fullWidth
              lineWrap
              columns={actionColumns}
            >
              <DataTable.EmptyState>
                No corrective action listed yet.
              </DataTable.EmptyState>
            </DataTable>
          </Section>
        </Surface>

        {/* Right rail: business impact first, because it is the first question of whoever opens a post-mortem. */}
        <Flex flexDirection="column" gap={16} style={{ minWidth: 0 }}>
          <section id="pm-impact" style={{ scrollMarginTop: 16 }}>
            <Surface
              style={{
                padding: 16,
                display: "flex",
                flexDirection: "column",
                gap: 12,
                minWidth: 0,
              }}
            >
              <RailHeading icon={<WarningIcon />} actions={sourceChip}>
                Business impact
              </RailHeading>
              {headline ? (
                <Flex alignItems="baseline" gap={8} flexWrap="wrap">
                  <Text
                    style={{
                      fontSize: 36,
                      lineHeight: "42px",
                      fontWeight: 700,
                    }}
                  >
                    {headline.value}
                  </Text>
                  <Subtle>{headline.label}</Subtle>
                </Flex>
              ) : (
                <Subtle>
                  No impact figure was recorded for this incident.
                </Subtle>
              )}
              <Flex flexDirection="column" gap={8}>
                {impact.ordersAtRisk !== undefined && (
                  <FactRow label="Orders at risk">
                    {num(impact.ordersAtRisk)}
                  </FactRow>
                )}
                {impact.failedOrders !== undefined && (
                  <FactRow label="Orders that failed">
                    {num(impact.failedOrders)}
                  </FactRow>
                )}
                {impact.affectedSessions !== undefined && (
                  <FactRow label="Sessions affected">
                    {num(impact.affectedSessions)}
                  </FactRow>
                )}
                {impact.affectedUsers !== undefined &&
                  headline?.label !== "users affected" && (
                    <FactRow label="Users affected">
                      {num(impact.affectedUsers)}
                    </FactRow>
                  )}
              </Flex>
              {impact.source !== "bizevents" && (
                <MessageContainer variant="neutral">
                  <MessageContainer.Description>
                    {impact.source === "estimate"
                      ? "These figures are estimated: no business event measures this outcome."
                      : "Impact was not measured."}
                  </MessageContainer.Description>
                </MessageContainer>
              )}
            </Surface>
          </section>

          <section id="pm-bizevents" style={{ scrollMarginTop: 16 }}>
            <Surface
              color="primary"
              style={{
                padding: 16,
                display: "flex",
                flexDirection: "column",
                gap: 12,
                minWidth: 0,
              }}
            >
              <RailHeading icon={<AiIcon />}>
                Suggested business events
              </RailHeading>
              <Subtle>
                Measure next time what had to be estimated this time.
              </Subtle>
              {pm.suggestedBizevents.map((b) => (
                <BizeventCard
                  key={b.name}
                  event={b}
                  incident={inc}
                  config={config}
                  request={request}
                />
              ))}
              {pm.suggestedBizevents.length === 0 && (
                <Subtle>Impact was measured; nothing to suggest.</Subtle>
              )}
            </Surface>
          </section>

          <section id="pm-sources" style={{ scrollMarginTop: 16 }}>
            <Surface
              style={{
                padding: 16,
                display: "flex",
                flexDirection: "column",
                gap: 8,
                minWidth: 0,
              }}
            >
              <RailHeading icon={<LinkIcon />}>Sources</RailHeading>
              <FactRow label="Incident journal (ACC)">
                {inc ? `${num(inc.journal.length)} entries` : "—"}
              </FactRow>
              <FactRow label="ITSM journal entries">
                {itsmEntries !== undefined ? num(itsmEntries) : "—"}
              </FactRow>
              <FactRow label="Timeline items">
                {num(pm.timeline.length)}
              </FactRow>
              {inc?.humanWarRoom && (
                <FactRow
                  label={`Human war room (${inc.humanWarRoom.provider})`}
                >
                  {inc.humanWarRoom.joinedRoles.length} role
                  {inc.humanWarRoom.joinedRoles.length === 1 ? "" : "s"}
                </FactRow>
              )}
            </Surface>
          </section>
        </Flex>
      </Grid>
    </PageLayout.Content>
  );
};
