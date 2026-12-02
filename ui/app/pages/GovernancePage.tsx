/**
 * ITIL governance — "Do ACC and the ITSM tell the same story?"
 * Focal point: three practice lanes (incident, change, problem) with the focused incident's records lit
 * together and aligned on the first row (Gestalt common fate, common region). ACC is a mirror, not the
 * ITSM: no card edits a record, and every value shown is a reference ACC already holds.
 */
import React, { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { PageLayout, Flex, Grid, Surface } from "@dynatrace/strato-components/layouts";
import { Heading, Text } from "@dynatrace/strato-components/typography";
import { Chip } from "@dynatrace/strato-components/content";
import { Button } from "@dynatrace/strato-components/buttons";
import {
  ArrowRightIcon,
  CriticalIcon,
  DocumentIcon,
  ListIcon,
  MagnifyingGlassIcon,
  RepeatIcon,
  SyncIcon,
  ViewIcon,
  WarningIcon,
  WorkflowIcon,
} from "@dynatrace/strato-icons";
import Colors from "@dynatrace/strato-design-tokens/colors";
import { useAcc } from "../data/AccContext";
import { SeverityChip, StatusChip, Subtle } from "../components/ui";
import { ago, clock, dateTime } from "../components/format";
import { agentName } from "../core/agents";
import { deriveGovernance, focusFirst, ITSM_NAME } from "../components/governance/derive";
import { CardHead, CardTitle, DirectionChip, Dot, EmptyCard, InfoNote, Lane, MetaLine, Mono, RecordCard, RecurrenceRow } from "../components/governance/parts";

const LOG_ROWS = 8;
/** Time only for today; date and time for older entries. */
const stamp = (iso: string) => (Date.now() - new Date(iso).getTime() < 86_400_000 ? clock(iso) : dateTime(iso));

export const GovernancePage = () => {
  const { incidents, postmortems, approvals, config, loading } = useAcc();
  const navigate = useNavigate();
  const g = useMemo(() => deriveGovernance(incidents, postmortems, approvals, config.itsm), [incidents, postmortems, approvals, config.itsm]);
  const [picked, setPicked] = useState<string | undefined>();
  const focusId = picked && incidents.some((i) => i.id === picked) ? picked : g.defaultFocus;
  const focus = g.incidents.find((r) => r.inc.id === focusId);
  const itsm = ITSM_NAME[g.system];
  const isFocused = (incs: { id: string }[]) => !!focusId && incs.some((i) => i.id === focusId);

  const incidentCards = focusFirst(g.incidents, (r) => r.inc.id === focusId);
  const changeCards = focusFirst(g.changes, (c) => isFocused(c.incidents));
  const problemCards = focusFirst(g.problems, (p) => isFocused(p.incidents));
  const maxRecurrence = Math.max(1, ...g.recurrence.map((r) => r.count));

  return (
    <PageLayout.Content>
      <Flex flexDirection="column" padding={24} gap={12}>
        {/* Sync strip: visibility of system status, read-only by construction. */}
        <Surface style={{ padding: 16, display: "flex", alignItems: "flex-start", gap: 12 }}>
          <Surface
            color={g.syncErrors.length ? "critical" : g.system === "none" ? "warning" : g.lastSyncAt && !loading ? "success" : "neutral"}
            style={{ padding: 8, display: "flex", flex: "none" }}
            aria-hidden
          >
            <SyncIcon />
          </Surface>
          <Flex flexDirection="column" gap={8} style={{ flex: 1, minWidth: 0 }}>
            <Flex justifyContent="space-between" alignItems="center" gap={16} flexWrap="wrap">
              <Flex flexDirection="column" gap={2} style={{ minWidth: 0 }}>
                <Heading level={5}>
                  {g.system === "none" ? "No ITSM configured" : g.lastSyncAt ? `${itsm} last synced ${ago(g.lastSyncAt)}` : `${itsm}: no sync yet`}
                </Heading>
                <Subtle>
                  {g.itsmEntries24h} ITSM journal {g.itsmEntries24h === 1 ? "entry" : "entries"} in 24 h ·{" "}
                  {g.syncErrors.length ? `${g.syncErrors.length} record${g.syncErrors.length > 1 ? "s" : ""} with a sync error` : "no record with a sync error"}
                </Subtle>
              </Flex>
              <Flex alignItems="center" gap={8} style={{ color: Colors.Text.Neutral.Subdued }}>
                <ViewIcon />
                <Subtle>Read-only: the official record lives in the ITSM</Subtle>
              </Flex>
            </Flex>
            <Flex alignItems="center" gap={8} flexWrap="wrap">
              <Chip size="condensed">Incidents · {g.openIncidentRecords} open</Chip>
              <Chip size="condensed">Changes · {g.changes.length} referenced</Chip>
              <Chip size="condensed">Problems · {g.problems.length} referenced</Chip>
              <Flex alignItems="center" gap={4} style={{ color: Colors.Text.Warning.Default }}>
                <WarningIcon />
                <Text textStyle="small" style={{ color: Colors.Text.Warning.Default }}>
                  Simulated ITSM executor: record numbers are placeholders
                </Text>
              </Flex>
            </Flex>
          </Flex>
        </Surface>

        <Grid gridTemplateColumns="repeat(3, minmax(0, 1fr)) minmax(240px, 0.85fr)" gap={12} style={{ alignItems: "start" }}>
          {/* Incidents */}
          <Lane
            icon={<CriticalIcon />}
            title="Incidents"
            practice="Incident management"
            footer={
              <>
                <MetaLine icon={<ListIcon />}>Open first, then by severity</MetaLine>
                {focus && (
                  <Button size="condensed" variant="default" onClick={() => navigate(`/incidents/${focus.inc.id}`)}>
                    Open focused incident
                    <Button.Suffix>
                      <ArrowRightIcon />
                    </Button.Suffix>
                  </Button>
                )}
              </>
            }
          >
            {incidentCards.map((r) => {
              const closed = r.inc.status === "resolved" || r.inc.status === "closed";
              return (
                <RecordCard key={r.inc.id} selected={r.inc.id === focusId} onSelect={() => setPicked(r.inc.id)}>
                  <CardHead number={r.number ? <Mono>{r.number}</Mono> : <Mono tone={Colors.Text.Warning.Default}>record pending</Mono>}>
                    <SeverityChip severity={r.inc.severity} />
                    <StatusChip status={r.inc.status} />
                  </CardHead>
                  <CardTitle dim={closed}>{r.inc.title}</CardTitle>
                  <Flex justifyContent="space-between" gap={8} flexWrap="wrap">
                    {r.inc.itsm.syncError ? (
                      <Dot tone="critical">sync error: {r.inc.itsm.syncError}</Dot>
                    ) : r.number ? (
                      <Dot tone="success">synced {ago(r.inc.itsm.lastSyncAt)}</Dot>
                    ) : (
                      <Dot tone="warning">not in the ITSM yet</Dot>
                    )}
                    <Subtle>
                      {r.linkedProblem ? `linked to ${r.linkedProblem}` : r.linkedChanges.length ? `linked to ${r.linkedChanges.join(", ")}` : `${r.itsmEntries} ITSM journal ${r.itsmEntries === 1 ? "entry" : "entries"}`}
                    </Subtle>
                  </Flex>
                </RecordCard>
              );
            })}
            {!loading && g.incidents.length === 0 && <EmptyCard>No ACC incident yet. The Governance Agent creates the ITSM incident when one is declared.</EmptyCard>}
          </Lane>

          {/* Changes */}
          <Lane icon={<WorkflowIcon />} title="Changes" practice="Change enablement" footer={<MetaLine icon={<ListIcon />}>Type and state live in the ITSM</MetaLine>}>
            {changeCards.map((c) => (
              <RecordCard key={c.number} selected={isFocused(c.incidents)} onSelect={c.incidents[0] ? () => setPicked(c.incidents[0].id) : undefined}>
                <CardHead number={<Mono>{c.number}</Mono>}>
                  {c.postmortems.length > 0 && <Chip size="condensed">from post-mortem</Chip>}
                </CardHead>
                {c.note ? <CardTitle>{c.note.text}</CardTitle> : <CardTitle dim>Referenced by {c.actions} corrective action{c.actions === 1 ? "" : "s"}</CardTitle>}
                {c.note && <MetaLine icon={<SyncIcon />}>{agentName(c.note.actor)} · {stamp(c.note.at)}</MetaLine>}
                {c.incidents.map((i) => (
                  <MetaLine key={i.id} icon={<CriticalIcon />}>
                    for {i.itsm.incident ?? i.id} · {i.title}
                  </MetaLine>
                ))}
              </RecordCard>
            ))}
            {!loading && g.changes.length === 0 && <EmptyCard>No change referenced. Production actions approved through the gateway are registered as changes before they run.</EmptyCard>}
          </Lane>

          {/* Problems */}
          <Lane icon={<MagnifyingGlassIcon />} title="Problems" practice="Problem management" footer={<MetaLine icon={<ViewIcon />}>ACC keeps the reference; work the record in the ITSM</MetaLine>}>
            {g.candidates.map((c) => (
              <RecordCard key={c.key} dashed selected={c.inc.id === focusId} onSelect={() => setPicked(c.inc.id)}>
                <CardHead number={<Mono>Problem to open</Mono>}>
                  <Chip size="condensed" color="primary">
                    {c.source === "approval" ? "Waiting for approval" : "Recommended"}
                  </Chip>
                </CardHead>
                <CardTitle>{c.inc.title}</CardTitle>
                <MetaLine icon={<RepeatIcon />}>{c.text}</MetaLine>
              </RecordCard>
            ))}
            {problemCards.map((p) => (
              <RecordCard key={p.number} selected={isFocused(p.incidents)} onSelect={p.incidents[0] ? () => setPicked(p.incidents[0].id) : undefined}>
                <CardHead number={<Mono>{p.number}</Mono>} />
                <CardTitle dim={!p.note}>{p.note?.text ?? (p.postmortems[0] ? `Referenced by the post-mortem of “${p.postmortems[0].title}”` : "Problem record")}</CardTitle>
                {p.postmortems.length > 0 && (
                  <MetaLine icon={<DocumentIcon />}>
                    Post-mortem attached · {p.actions} corrective action{p.actions === 1 ? "" : "s"}
                  </MetaLine>
                )}
                {p.incidents.map((i) => (
                  <MetaLine key={i.id} icon={<CriticalIcon />}>
                    for {i.itsm.incident ?? i.id}
                  </MetaLine>
                ))}
              </RecordCard>
            ))}
            {!loading && g.problems.length === 0 && g.candidates.length === 0 && <EmptyCard>No problem record referenced yet.</EmptyCard>}
            <InfoNote>A problem is opened when the same root cause recurs within 30 days, or when a post-mortem lists corrective actions.</InfoNote>
          </Lane>

          {/* Right rail: recurrence and sync log */}
          <Flex flexDirection="column" gap={12} style={{ minWidth: 0 }}>
            <Surface style={{ padding: 16, display: "flex", flexDirection: "column", gap: 12, minWidth: 0 }}>
              <Flex alignItems="center" gap={8}>
                <RepeatIcon />
                <Heading level={5}>Repeat incidents, 30 days</Heading>
              </Flex>
              {g.recurrence.filter((r) => r.count > 1).map((r) => (
                <RecurrenceRow key={r.service} service={r.service} count={r.count} max={maxRecurrence} />
              ))}
              {!g.recurrence.some((r) => r.count > 1) && <Subtle>No service had more than one ACC incident in the last 30 days.</Subtle>}
            </Surface>
            <Surface style={{ padding: 16, display: "flex", flexDirection: "column", gap: 12, minWidth: 0 }}>
              <Flex alignItems="center" gap={8}>
                <ListIcon />
                <Heading level={5}>Sync log</Heading>
              </Flex>
              {g.log.slice(0, LOG_ROWS).map((e, i) => (
                <Flex key={e.id} gap={8} style={{ paddingTop: i ? 8 : 0, borderTop: i ? `1px solid ${Colors.Border.Neutral.Default}` : undefined }}>
                  <Text textStyle="small" style={{ fontFamily: "monospace", color: Colors.Text.Neutral.Subdued, flex: "none", fontVariantNumeric: "tabular-nums" }}>
                    {stamp(e.at)}
                  </Text>
                  <Flex flexDirection="column" gap={4} style={{ minWidth: 0 }}>
                    <span>
                      <DirectionChip outbound={e.outbound} actor={agentName(e.actor)} />
                    </span>
                    <Text textStyle="small" style={{ overflowWrap: "anywhere" }}>
                      {e.text}
                    </Text>
                  </Flex>
                </Flex>
              ))}
              {g.log.length === 0 && (
                <Flex alignItems="center" gap={8} style={{ color: Colors.Text.Neutral.Subdued }}>
                  <WarningIcon />
                  <Subtle>No ITSM entry in the journal yet.</Subtle>
                </Flex>
              )}
              {g.log.length > LOG_ROWS && <Subtle>Newest {LOG_ROWS} of {g.log.length}. Each incident page keeps its full journal.</Subtle>}
            </Surface>
          </Flex>
        </Grid>
      </Flex>
    </PageLayout.Content>
  );
};
