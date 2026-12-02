/**
 * ITIL governance — "Is every incident, problem and change officially recorded, and in sync?"
 * ACC never becomes the ITSM: this screen only shows references and sync health (match between system and real world, Nielsen #2).
 */
import React from "react";
import { useNavigate } from "react-router-dom";
import { PageLayout, Flex, Grid } from "@dynatrace/strato-components/layouts";
import { Text, Strong } from "@dynatrace/strato-components/typography";
import { DataTable, type DataTableColumnDef } from "@dynatrace/strato-components/tables";
import { Chip } from "@dynatrace/strato-components/content";
import { useAcc } from "../data/AccContext";
import { Kpi, PageTitle, Panel, SeverityChip, Subtle } from "../components/ui";
import { ago } from "../components/format";
import type { Incident } from "../core/model";

interface Row {
  id: string;
  inc: Incident;
}

const columns: DataTableColumnDef<Row>[] = [
  { id: "sev", header: "Sev", accessor: (r: Row) => r.inc.severity, width: 64, cell: ({ rowData }) => <SeverityChip severity={rowData.inc.severity} /> },
  { id: "acc", header: "ACC incident", accessor: (r: Row) => r.inc.title, width: "content" },
  { id: "incident", header: "ITSM incident", accessor: (r: Row) => r.inc.itsm.incident ?? "", width: 140, cell: ({ rowData }) => (rowData.inc.itsm.incident ? <Text>{rowData.inc.itsm.incident}</Text> : <Chip size="condensed" color="warning">pending</Chip>) },
  { id: "problem", header: "Problem", accessor: (r: Row) => r.inc.itsm.problem ?? "—", width: 130 },
  { id: "changes", header: "Changes", accessor: (r: Row) => r.inc.itsm.changes?.join(", ") ?? "—", width: 160 },
  { id: "sync", header: "Last sync", accessor: (r: Row) => r.inc.itsm.lastSyncAt ?? "", width: 120, cell: ({ rowData }) => <Text>{rowData.inc.itsm.syncError ? "error" : ago(rowData.inc.itsm.lastSyncAt)}</Text> },
];

const Rule = ({ title, text }: { title: string; text: string }) => (
  <Flex flexDirection="column" gap={2}>
    <Strong>{title}</Strong>
    <Text textStyle="small">{text}</Text>
  </Flex>
);

export const GovernancePage = () => {
  const { incidents, approvals, config, loading } = useAcc();
  const navigate = useNavigate();
  const rows: Row[] = incidents.map((inc) => ({ id: inc.id, inc }));
  const missing = incidents.filter((i) => !i.itsm.incident && i.status !== "closed");
  const changes = incidents.reduce((n, i) => n + (i.itsm.changes?.length ?? 0), 0);
  const problems = incidents.filter((i) => i.itsm.problem).length;
  const prodActions = approvals.filter((a) => a.status === "approved" && a.request.environment === "production").length;
  return (
    <PageLayout.Content>
      <Flex flexDirection="column" padding={24} gap={16}>
        <PageTitle title="ITIL governance" subtitle={`The Governance Agent keeps the official records in ${config.itsm === "none" ? "no ITSM (not configured)" : config.itsm === "servicenow" ? "ServiceNow" : "Jira Service Management"}. ACC stores references only.`} />
        <Grid gridTemplateColumns="repeat(4, minmax(0, 1fr))" gap={12}>
          <Kpi label="Incidents without ITSM record" value={missing.length} tone={missing.length ? "warning" : "success"} hint="the agent creates them within 5 minutes" />
          <Kpi label="Change records" value={changes} hint={`${prodActions} approved production actions`} />
          <Kpi label="Problem records" value={problems} hint="opened on recurrence or by post-mortem" />
          <Kpi label="Sync errors" value={incidents.filter((i) => i.itsm.syncError).length} tone="success" />
        </Grid>
        <Grid gridTemplateColumns="minmax(0, 2fr) minmax(0, 1fr)" gap={16}>
          <Panel title="Records per incident" question="Does every ACC incident have its official counterpart?">
            <DataTable data={rows} columns={columns} rowId={(r) => r.id} loading={loading} fullWidth sortable interactiveRows onActiveRowChange={(rid: string | null) => rid && navigate(`/incidents/${rid}`)}>
              <DataTable.EmptyState>No incident to govern yet.</DataTable.EmptyState>
            </DataTable>
          </Panel>
          <Panel title="Rules the agent follows" question="What does the Governance Agent do on its own?">
            <Flex flexDirection="column" gap={12}>
              <Rule title="Incident (L3)" text="Every ACC incident gets an ITSM incident, searched first by correlation key to avoid duplicates, and updated with work notes written by Dynatrace Intelligence." />
              <Rule title="Change (L2 in production)" text="Every production action approved through the gateway is registered as an emergency change before it runs; the change manager approves when policy requires." />
              <Rule title="Problem (L3)" text="Opened when the same root cause recurs within 30 days, or when a post-mortem lists corrective actions." />
              <Rule title="Closure" text="The ITSM incident is resolved when Dynatrace closes the problem and recovery is verified." />
              <Subtle>This version uses a simulated ITSM executor: the record numbers are placeholders until a ServiceNow or Jira connection is configured (see Help → Setup).</Subtle>
            </Flex>
          </Panel>
        </Grid>
      </Flex>
    </PageLayout.Content>
  );
};
