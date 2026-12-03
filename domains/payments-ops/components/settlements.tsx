"use client";

import { useMemo } from "react";
import { DataTable, EmptyState, Panel, StatusBadge } from "@/ui/primitives";
import { ROWS_PER_DENSITY } from "@/ui/density";
import { usePayments } from "../store";
import { settlementMismatches } from "../lib/analysis";
import { money } from "../lib/format";
import type { ComponentProps } from "./overview";

export function SettlementsList({ density }: ComponentProps) {
  const data = usePayments((s) => s.data);
  if (!data) return null;
  const rows = [...data.settlements]
    .sort((a, b) => (a.date < b.date ? 1 : -1))
    .slice(0, ROWS_PER_DENSITY[density] + 4);

  return (
    <Panel title="Settlement batches" subtitle={`${data.settlements.length} batches`} morphKey="settlements-list">
      <DataTable
        caption="Settlement batches by date and gateway"
        rows={rows}
        rowKey={(s) => s.id}
        columns={[
          { key: "date", header: "Date", render: (s) => s.date },
          { key: "gateway", header: "Gateway", render: (s) => s.gateway },
          { key: "expected", header: "Expected", numeric: true, render: (s) => money(s.expected) },
          { key: "received", header: "Received", numeric: true, render: (s) => money(s.received) },
          {
            key: "status",
            header: "Status",
            render: (s) =>
              s.status === "matched" ? (
                <StatusBadge tone="good" label="Matched" />
              ) : (
                <StatusBadge tone="warning" label="Mismatch" />
              ),
          },
        ]}
      />
    </Panel>
  );
}

export function SettlementRecon({ density }: ComponentProps) {
  const data = usePayments((s) => s.data);
  const mismatches = useMemo(() => settlementMismatches(data?.settlements ?? []), [data]);
  if (!data) return null;

  const shortfall = mismatches.reduce((sum, s) => sum + (s.expected - s.received), 0);

  return (
    <Panel
      title="Reconciliation"
      subtitle={
        mismatches.length === 0
          ? "Every batch matches"
          : `${mismatches.length} batches short by ${money(shortfall)} in total`
      }
      morphKey="settlement-recon"
    >
      {mismatches.length === 0 ? (
        <EmptyState title="Nothing to reconcile" />
      ) : (
        <DataTable
          caption="Settlement batches that do not match expected volume"
          rows={mismatches.slice(0, ROWS_PER_DENSITY[density])}
          rowKey={(s) => s.id}
          columns={[
            { key: "date", header: "Date", render: (s) => s.date },
            { key: "gateway", header: "Gateway", render: (s) => s.gateway },
            {
              key: "delta",
              header: "Shortfall",
              numeric: true,
              render: (s) => money(s.expected - s.received),
            },
          ]}
        />
      )}
    </Panel>
  );
}
