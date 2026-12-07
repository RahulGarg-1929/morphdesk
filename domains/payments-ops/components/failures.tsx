"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Button, DataTable, EmptyState, Field, Panel, StatusBadge, controlStyle } from "@/ui/primitives";
import { ROWS_PER_DENSITY } from "@/ui/density";
import { usePayments } from "../store";
import { failureBreakdown, relatedFailures } from "../lib/analysis";
import { clockUTC, failureLabel, money, percent, sinceLabel } from "../lib/format";
import { GATEWAYS } from "../data/types";
import type { ComponentProps } from "./overview";

function useFailed() {
  const data = usePayments((s) => s.data);
  return useMemo(() => (data?.transactions ?? []).filter((t) => t.status === "failed"), [data]);
}

export function FailedTxTable({ density }: ComponentProps) {
  const failed = useFailed();
  const selectedTxId = usePayments((s) => s.selectedTxId);
  const selectTx = usePayments((s) => s.selectTx);
  const [gateway, setGateway] = useState("all");
  const [showAll, setShowAll] = useState(false);

  const filtered = useMemo(
    () => (gateway === "all" ? failed : failed.filter((t) => t.gateway === gateway)),
    [failed, gateway],
  );
  const limit = ROWS_PER_DENSITY[density];
  const rows = showAll ? filtered.slice(0, 50) : filtered.slice(0, limit);

  return (
    <Panel
      title="Failed transactions"
      subtitle={`${filtered.length} failures`}
      morphKey="failed-tx-table"
      actions={
        <Field label="Gateway" id="failed-gateway">
          <select
            id="failed-gateway"
            value={gateway}
            onChange={(e) => setGateway(e.target.value)}
            className="rounded-[var(--radius)] border"
            style={controlStyle}
          >
            <option value="all">All gateways</option>
            {GATEWAYS.map((g) => (
              <option key={g} value={g}>
                {g}
              </option>
            ))}
          </select>
        </Field>
      }
    >
      <DataTable
        caption="Failed transactions, newest first"
        rows={rows}
        rowKey={(t) => t.id}
        selectedKey={selectedTxId}
        selectLabel="Investigate"
        onSelect={(t) => void selectTx(t.id)}
        empty="No failures match this filter."
        columns={[
          { key: "time", header: "Time", render: (t) => clockUTC(t.ts) },
          { key: "gateway", header: "Gateway", render: (t) => t.gateway },
          { key: "bin", header: "BIN", render: (t) => t.issuerBin },
          { key: "reason", header: "Reason", render: (t) => failureLabel(t.failureCode) },
          { key: "amount", header: "Amount", numeric: true, render: (t) => money(t.amount) },
        ]}
      />
      {filtered.length > limit ? (
        <Button variant="quiet" onClick={() => setShowAll((v) => !v)} ariaPressed={showAll}>
          {showAll ? `Show top ${limit}` : `Show more (${Math.min(filtered.length, 50) - limit} more)`}
        </Button>
      ) : null}
    </Panel>
  );
}

/**
 * Ranked failure reasons. One measure, so one hue: magnitude is carried by bar
 * length, and the sequential blue stays constant rather than coding rank.
 */
export function FailureReasons({ density, preferTables }: ComponentProps) {
  const failed = useFailed();
  const reasons = useMemo(() => failureBreakdown(failed), [failed]);
  if (reasons.length === 0) return <Panel title="Root cause" morphKey="failure-reasons"><EmptyState title="No failures to break down" /></Panel>;

  const max = reasons[0].count;
  const top = reasons[0];

  return (
    <Panel
      title="Root cause"
      subtitle={`${failureLabel(top.code)} is the largest group at ${percent(top.share, 0)}`}
      morphKey="failure-reasons"
    >
      {preferTables ? (
        <DataTable
          caption="Failure reasons by count"
          rows={reasons}
          rowKey={(r) => r.code}
          columns={[
            { key: "reason", header: "Reason", render: (r) => failureLabel(r.code) },
            { key: "count", header: "Failures", numeric: true, render: (r) => r.count },
            { key: "share", header: "Share", numeric: true, render: (r) => percent(r.share, 0) },
          ]}
        />
      ) : (
        <ul className="flex flex-col" style={{ gap: "calc(var(--gap) / 2)" }}>
          {reasons.map((r) => (
            <li key={r.code} className="flex min-w-0 flex-col" style={{ gap: "4px" }}>
              {/* Paragraphs, not sibling spans: as spans NVDA would read "Gateway timeout54". */}
              <div className="flex items-baseline justify-between" style={{ fontSize: "var(--fs-small)", gap: "8px" }}>
                <p>{failureLabel(r.code)}</p>
                <p className="tabular-nums" style={{ color: "var(--text-secondary)" }}>
                  {r.count} · {percent(r.share, 0)}
                </p>
              </div>
              <span
                aria-hidden="true"
                className="block h-2 rounded"
                style={{ background: "var(--surface-3)" }}
              >
                <span
                  className="block h-2 rounded"
                  style={{ width: `${(r.count / max) * 100}%`, background: "var(--seq-500)" }}
                />
              </span>
            </li>
          ))}
        </ul>
      )}
      {density !== "compact" ? (
        <p style={{ fontSize: "var(--fs-small)", color: "var(--text-secondary)" }}>
          Ranked by number of failed transactions in the loaded window.
        </p>
      ) : null}
    </Panel>
  );
}

export function TxDetail() {
  const data = usePayments((s) => s.data);
  const selectedTxId = usePayments((s) => s.selectedTxId);
  const tx = data?.transactions.find((t) => t.id === selectedTxId);

  if (!tx) {
    return (
      <Panel title="Transaction" morphKey="tx-detail">
        <EmptyState title="No transaction selected" hint="Choose Investigate on a row to load its detail." />
      </Panel>
    );
  }

  const fields: [string, string][] = [
    ["Transaction", tx.id],
    ["Merchant", tx.merchant],
    ["Amount", money(tx.amount)],
    ["Gateway", tx.gateway],
    ["Issuer BIN", tx.issuerBin],
    ["Attempts", String(tx.attempts)],
    ["Time", clockUTC(tx.ts)],
  ];

  return (
    <Panel
      title="Transaction detail"
      subtitle={tx.id}
      morphKey="tx-detail"
      actions={<StatusBadge tone="critical" label={failureLabel(tx.failureCode)} />}
    >
      <dl className="grid grid-cols-2 lg:grid-cols-3" style={{ gap: "var(--gap)" }}>
        {fields.map(([k, v]) => (
          <div key={k} className="min-w-0">
            <dt style={{ fontSize: "var(--fs-small)", color: "var(--text-secondary)" }}>{k}</dt>
            <dd className="truncate font-medium" style={{ fontSize: "var(--fs-small)" }}>
              {v}
            </dd>
          </div>
        ))}
      </dl>
    </Panel>
  );
}

export function EventTimeline() {
  const selectedTxId = usePayments((s) => s.selectedTxId);
  const events = usePayments((s) => (selectedTxId ? s.eventsByTx[selectedTxId] : undefined));

  if (!selectedTxId) {
    return (
      <Panel title="Timeline" morphKey="event-timeline">
        <EmptyState title="No transaction selected" />
      </Panel>
    );
  }
  if (!events) {
    return (
      <Panel title="Timeline" morphKey="event-timeline">
        <p style={{ fontSize: "var(--fs-small)", color: "var(--text-secondary)" }}>Loading timeline…</p>
      </Panel>
    );
  }

  return (
    <Panel title="Timeline" subtitle={selectedTxId} morphKey="event-timeline">
      {events.length === 0 ? (
        <EmptyState title="No events recorded" />
      ) : (
        <ol className="flex flex-col" style={{ gap: "calc(var(--gap) / 2)" }}>
          {events.map((e) => (
            <li key={e.id} className="flex min-w-0 items-baseline" style={{ gap: "var(--gap)" }}>
              {/* Paragraphs, not sibling spans: as spans the time ran into the event ("09:56 UTCPayment…"). */}
              <p className="tabular-nums shrink-0" style={{ fontSize: "var(--fs-small)", color: "var(--text-secondary)" }}>
                {clockUTC(e.ts)}
              </p>
              <p className="min-w-0" style={{ fontSize: "var(--fs-small)" }}>
                {e.detail}
              </p>
            </li>
          ))}
        </ol>
      )}
    </Panel>
  );
}

export function RelatedEvents({ density }: ComponentProps) {
  const data = usePayments((s) => s.data);
  const selectedTxId = usePayments((s) => s.selectedTxId);
  const selectTx = usePayments((s) => s.selectTx);
  const tx = data?.transactions.find((t) => t.id === selectedTxId);
  const related = useMemo(
    () => (data && tx ? relatedFailures(data.transactions, tx) : []),
    [data, tx],
  );

  if (!tx) {
    return (
      <Panel title="Related failures" morphKey="related-events">
        <EmptyState title="No transaction selected" />
      </Panel>
    );
  }

  return (
    <Panel
      title="Related failures"
      subtitle={`Same gateway, BIN and reason within 6 hours — ${related.length} found`}
      morphKey="related-events"
    >
      <DataTable
        caption="Related failed transactions"
        rows={related.slice(0, ROWS_PER_DENSITY[density])}
        rowKey={(t) => t.id}
        selectLabel="Open"
        onSelect={(t) => void selectTx(t.id)}
        empty="No related failures. This one looks isolated."
        columns={[
          { key: "time", header: "Time", render: (t) => (data ? sinceLabel(t.ts, data.now) : clockUTC(t.ts)) },
          { key: "merchant", header: "Merchant", render: (t) => t.merchant },
          { key: "amount", header: "Amount", numeric: true, render: (t) => money(t.amount) },
        ]}
      />
    </Panel>
  );
}

/**
 * Resolution step. "Mark resolved" is destructive, so it asks for confirmation
 * and is never the first control in the stage.
 */
export function ResolutionActions() {
  const selectedTxId = usePayments((s) => s.selectedTxId);
  const logAction = usePayments((s) => s.logAction);
  const [confirming, setConfirming] = useState(false);
  const [done, setDone] = useState<string | null>(null);
  const focusNext = useRef<"confirm" | "trigger" | null>(null);
  const row = useRef<HTMLDivElement>(null);

  // "Mark resolved…" is replaced by the confirm step and comes back after it.
  // Without this, focus fell to the page body and a keyboard user was sent
  // back to the top of the page (found by a keyboard run, Dec 7).
  useEffect(() => {
    const want = focusNext.current;
    if (!want) return;
    focusNext.current = null;
    const buttons = [...(row.current?.querySelectorAll<HTMLButtonElement>("button") ?? [])];
    buttons.find((b) => (want === "confirm" ? b.textContent?.startsWith("Confirm") : b.textContent === "Mark resolved…"))?.focus();
  }, [confirming]);

  if (!selectedTxId) {
    return (
      <Panel title="Resolution" morphKey="resolution-actions">
        <EmptyState title="No transaction selected" hint="Pick a failure to act on it." />
      </Panel>
    );
  }

  const act = (label: string) => {
    logAction(label, selectedTxId);
    setDone(label);
    if (confirming) focusNext.current = "trigger";
    setConfirming(false);
  };

  return (
    <Panel title="Resolution" subtitle={selectedTxId} morphKey="resolution-actions">
      <div ref={row} className="flex flex-wrap" style={{ gap: "calc(var(--gap) / 2)" }}>
        <Button variant="primary" onClick={() => act("Retried payment")}>
          Retry payment
        </Button>
        <Button onClick={() => act("Contacted issuer")}>Contact issuer</Button>
        {confirming ? (
          <>
            <Button variant="danger" onClick={() => act("Marked resolved")}>
              Confirm: mark resolved
            </Button>
            <Button
              variant="quiet"
              onClick={() => {
                focusNext.current = "trigger";
                setConfirming(false);
              }}
            >
              Cancel
            </Button>
          </>
        ) : (
          <Button
            variant="danger"
            onClick={() => {
              focusNext.current = "confirm";
              setConfirming(true);
            }}
          >
            Mark resolved…
          </Button>
        )}
      </div>
      <p aria-live="polite" style={{ fontSize: "var(--fs-small)", color: "var(--text-secondary)" }}>
        {done ? `${done} for ${selectedTxId}. Recorded in the action log.` : "No action taken yet."}
      </p>
    </Panel>
  );
}
