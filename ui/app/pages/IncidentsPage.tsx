/** Incident list — "Which incidents exist, and which need attention first?" Sorted by open-first, then severity. */
import React from "react";
import { useNavigate } from "react-router-dom";
import { PageLayout, Flex } from "@dynatrace/strato-components/layouts";
import { Text } from "@dynatrace/strato-components/typography";
import {
  DataTable,
  type DataTableColumnDef,
} from "@dynatrace/strato-components/tables";
import { Chip } from "@dynatrace/strato-components/content";
import { useAcc } from "../data/AccContext";
import { PageTitle, SeverityChip, StatusChip } from "../components/ui";
import { dateTime, duration, since } from "../components/format";
import type { Incident } from "../core/model";

const columns: DataTableColumnDef<Incident>[] = [
  {
    id: "severity",
    header: "Sev",
    accessor: "severity",
    width: 64,
    cell: ({ rowData }) => (
      <DataTable.DefaultCell>
        <SeverityChip severity={rowData.severity} />
      </DataTable.DefaultCell>
    ),
  },
  { id: "title", header: "Incident", accessor: "title", width: "content" },
  {
    id: "status",
    header: "Status",
    accessor: "status",
    width: 160,
    cell: ({ rowData }) => (
      <DataTable.DefaultCell>
        <StatusChip status={rowData.status} />
      </DataTable.DefaultCell>
    ),
  },
  {
    id: "lens",
    header: "Lens",
    accessor: "lens",
    width: 80,
    cell: ({ rowData }) => (
      <DataTable.DefaultCell>
        <Chip size="condensed">{rowData.lens}</Chip>
      </DataTable.DefaultCell>
    ),
  },
  {
    id: "services",
    header: "Services",
    accessor: (r: Incident) => r.services.join(", "),
    width: 220,
  },
  {
    id: "itsm",
    header: "ITSM",
    accessor: (r: Incident) => r.itsm.incident ?? "pending",
    width: 130,
  },
  {
    id: "declared",
    header: "Declared",
    accessor: "declaredAt",
    width: 130,
    cell: ({ rowData }) => (
      <DataTable.DefaultCell>
        <Text>{dateTime(rowData.declaredAt)}</Text>
      </DataTable.DefaultCell>
    ),
  },
  {
    id: "age",
    header: "Duration",
    accessor: (r: Incident) => since(r.declaredAt),
    width: 110,
    cell: ({ rowData }) => (
      <DataTable.DefaultCell>
        <Text>
          {rowData.resolvedAt
            ? duration(
                (new Date(rowData.resolvedAt).getTime() -
                  new Date(rowData.declaredAt).getTime()) /
                  1000,
              )
            : duration(since(rowData.declaredAt))}
        </Text>
      </DataTable.DefaultCell>
    ),
  },
];

const RANK = {
  declared: 0,
  investigating: 1,
  mitigating: 2,
  monitoring: 3,
  resolved: 4,
  closed: 5,
} as const;

export const IncidentsPage = () => {
  const { incidents, loading } = useAcc();
  const navigate = useNavigate();
  const rows = [...incidents].sort(
    (a, b) =>
      (RANK[a.status] >= 4 ? 1 : 0) - (RANK[b.status] >= 4 ? 1 : 0) ||
      a.severity.localeCompare(b.severity),
  );
  return (
    <PageLayout.Content>
      <Flex flexDirection="column" padding={24} gap={16}>
        <PageTitle
          title="Incidents"
          subtitle="Opened by the Incident Commander Agent from Dynatrace problems. The official record lives in your ITSM."
        />
        <DataTable
          data={rows}
          columns={columns}
          rowId={(r) => r.id}
          loading={loading}
          fullWidth
          sortable
          interactiveRows
          onActiveRowChange={(rid: string | null) =>
            rid && navigate(`/incidents/${rid}`)
          }
        >
          <DataTable.EmptyState>
            No incident yet. Install the agent workflows, or load the
            demonstration scenario in Settings.
          </DataTable.EmptyState>
        </DataTable>
      </Flex>
    </PageLayout.Content>
  );
};
