/**
 * Approvals — "What is waiting for my decision, and what was decided?"
 * One inbox regardless of channel (Slack, Teams and e-mail are adapters; the record lives in ACC).
 * Error prevention (Nielsen #5): each card states action, target, environment, risk, who asked, confidence and deadline.
 */
import React from "react";
import { PageLayout, Flex, Grid } from "@dynatrace/strato-components/layouts";
import { Text } from "@dynatrace/strato-components/typography";
import { DataTable, type DataTableColumnDef } from "@dynatrace/strato-components/tables";
import { Chip } from "@dynatrace/strato-components/content";
import { useAcc } from "../data/AccContext";
import { PageTitle, Panel, Subtle } from "../components/ui";
import { ApprovalCard } from "./IncidentPage";
import { dateTime } from "../components/format";
import { agentName } from "../core/agents";
import { ACTION_LABELS } from "../core/policy";
import type { Approval } from "../core/model";

const STATUS_COLOR = { pending: "warning", approved: "success", rejected: "critical", expired: "neutral" } as const;

const columns: DataTableColumnDef<Approval>[] = [
  { id: "status", header: "Decision", accessor: "status", width: 110, cell: ({ rowData }) => <Chip size="condensed" color={STATUS_COLOR[rowData.status]}>{rowData.status}</Chip> },
  { id: "action", header: "Action", accessor: (a: Approval) => `${ACTION_LABELS[a.request.action]}: ${a.request.target}`, width: "content" },
  { id: "env", header: "Environment", accessor: (a: Approval) => a.request.environment, width: 120 },
  { id: "by", header: "Asked by", accessor: (a: Approval) => agentName(String(a.request.requestedBy)), width: 190 },
  { id: "decidedBy", header: "Decided by", accessor: (a: Approval) => a.decidedBy ?? "—", width: 150 },
  { id: "when", header: "Decided", accessor: (a: Approval) => a.decidedAt ?? "", width: 130, cell: ({ rowData }) => <Text>{dateTime(rowData.decidedAt)}</Text> },
  { id: "result", header: "Result", accessor: (a: Approval) => a.execution?.message ?? a.comment ?? "", width: 320 },
];

export const ApprovalsPage = () => {
  const { approvals, loading, config } = useAcc();
  const pending = approvals.filter((a) => a.status === "pending");
  const history = approvals.filter((a) => a.status !== "pending");
  return (
    <PageLayout.Content>
      <Flex flexDirection="column" padding={24} gap={16}>
        <PageTitle
          title="Approvals"
          subtitle={`High-impact actions wait here for a person. Requests expire after ${config.approvalTimeoutMinutes} minutes; nothing runs on expiry.`}
        />
        <Panel title={`Waiting for a decision (${pending.length})`} question="Approve runs the action through the Action Gateway now. Reject records why it did not run.">
          {pending.length === 0 ? (
            <Subtle>Nothing waits for you. Agents act alone only where the autonomy policy allows it (L3).</Subtle>
          ) : (
            <Grid gridTemplateColumns="repeat(auto-fill, minmax(380px, 1fr))" gap={12}>
              {pending.map((a) => (
                <ApprovalCard key={a.id} a={a} />
              ))}
            </Grid>
          )}
        </Panel>
        <Panel title="Decision history" question="Who decided what, and what happened next? This is the audit trail.">
          <DataTable data={history} columns={columns} rowId={(r) => r.id} loading={loading} fullWidth sortable>
            <DataTable.EmptyState>No decision recorded yet.</DataTable.EmptyState>
          </DataTable>
        </Panel>
      </Flex>
    </PageLayout.Content>
  );
};
