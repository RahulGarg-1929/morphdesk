"use client";

import { Button, DataTable, EmptyState, Field, Panel, StatusBadge, controlStyle } from "@/ui/primitives";
import { ROWS_PER_DENSITY } from "@/ui/density";
import { usePayments } from "../store";
import { dayUTC, money, sinceLabel } from "../lib/format";
import { openDisputesByDue } from "../lib/analysis";
import type { ComponentProps } from "./overview";

export function DisputesQueue({ density }: ComponentProps) {
  const data = usePayments((s) => s.data);
  const selectedDisputeId = usePayments((s) => s.selectedDisputeId);
  const selectDispute = usePayments((s) => s.selectDispute);
  if (!data) return null;

  // Soonest due first, as the caption says (it said so before it was true).
  const open = openDisputesByDue(data.disputes);

  return (
    <Panel title="Disputes" subtitle={`${open.length} open`} morphKey="disputes-queue">
      <DataTable
        caption="Open disputes by due date"
        rows={open.slice(0, ROWS_PER_DENSITY[density])}
        rowKey={(d) => d.id}
        selectedKey={selectedDisputeId}
        selectLabel="Respond to"
        onSelect={(d) => selectDispute(d.id)}
        empty="No open disputes."
        columns={[
          { key: "id", header: "Dispute", render: (d) => d.id },
          { key: "reason", header: "Reason", render: (d) => d.reason.replace(/_/g, " ") },
          { key: "amount", header: "Amount", numeric: true, render: (d) => money(d.amount) },
          { key: "due", header: "Due", render: (d) => dayUTC(d.dueDate) },
        ]}
      />
    </Panel>
  );
}

/**
 * Evidence form. The draft lives in the store, not in local state, so a layout
 * morph mid-sentence cannot discard what was typed.
 */
export function DisputeEvidence() {
  const data = usePayments((s) => s.data);
  const selectedDisputeId = usePayments((s) => s.selectedDisputeId);
  const draft = usePayments((s) => (selectedDisputeId ? (s.evidenceDraft[selectedDisputeId] ?? "") : ""));
  const setEvidenceDraft = usePayments((s) => s.setEvidenceDraft);
  const logAction = usePayments((s) => s.logAction);

  const dispute = data?.disputes.find((d) => d.id === selectedDisputeId);
  if (!dispute) {
    return (
      <Panel title="Evidence" morphKey="dispute-evidence">
        <EmptyState title="No dispute selected" hint="Choose a dispute to prepare evidence." />
      </Panel>
    );
  }

  return (
    <Panel
      title="Evidence"
      subtitle={`${dispute.id} · due ${dayUTC(dispute.dueDate)}`}
      morphKey="dispute-evidence"
      actions={<StatusBadge tone="warning" label={`Opened ${data ? sinceLabel(dispute.openedAt, data.now) : ""}`} />}
    >
      <Field
        label="Narrative for the issuer"
        id="evidence-text"
        hint="Saved as you type; a layout change will not lose it."
      >
        <textarea
          id="evidence-text"
          rows={4}
          value={draft}
          onChange={(e) => setEvidenceDraft(dispute.id, e.target.value)}
          aria-describedby="evidence-text-hint"
          className="w-full rounded-[var(--radius)] border"
          style={controlStyle}
        />
      </Field>
      <Button
        variant="primary"
        onClick={() => logAction("Submitted dispute evidence", dispute.id)}
        disabled={draft.trim().length === 0}
      >
        Submit evidence
      </Button>
    </Panel>
  );
}
