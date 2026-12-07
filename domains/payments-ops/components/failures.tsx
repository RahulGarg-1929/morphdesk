"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Button, DataTable, EmptyState, Field, Panel, StatusBadge, controlStyle } from "@/ui/primitives";
import { ROWS_PER_DENSITY } from "@/ui/density";
import { usePayments } from "../store";
import { dominantFailurePattern, failureBreakdown, relatedFailures, type FailurePattern } from "../lib/analysis";
import { clockUTC, failureLabel, money, percent, sinceLabel } from "../lib/format";
import { GATEWAYS } from "../data/types";
import type { ComponentProps } from "./overview";

function useFailed() {
  const data = usePayments((s) => s.data);
  return useMemo(() => (data?.transactions ?? []).filter((t) => t.status === "failed"), [data]);
}

/** The biggest cluster of failures in the loaded window, if there is a real one. */
export function useFailurePattern(): FailurePattern | null {
  const data = usePayments((s) => s.data);
  return useMemo(() => (data ? dominantFailurePattern(data.transactions) : null), [data]);
}

export function patternName(p: FailurePattern): string {
  return `${p.gateway} ${failureLabel(p.code).toLowerCase()}s on BIN ${p.issuerBin}`;
}

/**
 * The way out of an empty step: open the newest failure of the main pattern.
 * The button that was pressed disappears when the panel fills, so focus moves
 * to the panel's heading instead of falling to the page body.
 */
function useStartCase(headingId: string): { label: string; onClick: () => void } | undefined {
  const pattern = useFailurePattern();
  const selectTx = usePayments((s) => s.selectTx);
  if (!pattern) return undefined;
  return {
    label: `Open the latest ${pattern.gateway} ${failureLabel(pattern.code).toLowerCase()}`,
    onClick: () => {
      void selectTx(pattern.latestId);
      requestAnimationFrame(() => {
        const h = document.getElementById(headingId);
        if (!h) return;
        if (!h.hasAttribute("tabindex")) h.setAttribute("tabindex", "-1");
        h.focus();
      });
    },
  };
}

const PICK_HINT = "Or choose Investigate on any row in Failed transactions.";

/**
 * Step 1's headline: what the failures have in common, said before the table.
 * Computed from the loaded rows; shown only when one group is a real pattern.
 */
function PatternCallout({ pattern }: { pattern: FailurePattern }) {
  const selectTx = usePayments((s) => s.selectTx);
  const selectedTxId = usePayments((s) => s.selectedTxId);
  const following = selectedTxId === pattern.latestId;
  return (
    <div
      className="flex flex-wrap items-center justify-between rounded-[var(--radius)] border"
      style={{
        gap: "var(--gap)",
        padding: "calc(var(--pad) * 0.9) var(--pad)",
        background: "var(--status-critical-tint)",
        borderColor: "color-mix(in srgb, var(--status-critical) 35%, transparent)",
        borderInlineStartWidth: 4,
        borderInlineStartColor: "var(--status-critical)",
      }}
    >
      <div className="min-w-0 flex-1" style={{ minWidth: "min(16rem, 100%)" }}>
        <p
          className="font-semibold uppercase"
          style={{ fontSize: "calc(var(--fs-small) * 0.9)", letterSpacing: "0.05em", color: "var(--status-critical-ink)" }}
        >
          Pattern in the loaded failures
        </p>
        <p className="font-semibold" style={{ fontFamily: "var(--font-display)", fontSize: "calc(var(--fs) * 1.2)", lineHeight: 1.3, marginTop: 2 }}>
          {pattern.count} of {pattern.total} failures are {patternName(pattern)}, all since {clockUTC(pattern.since)}.
        </p>
        <p aria-live="polite" style={{ fontSize: "var(--fs-small)", color: "var(--text-secondary)", marginTop: 2 }}>
          {following
            ? `Following ${pattern.latestId}, the latest of them: Root cause, Related events and Resolution show it. Investigate any other row to follow that one instead.`
            : `${percent(pattern.share, 0)} of all failures in the window.`}
        </p>
      </div>
      <Button variant={following ? "secondary" : "primary"} onClick={() => void selectTx(pattern.latestId)}>
        Investigate this pattern
      </Button>
    </div>
  );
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
  const rows = showAll ? filtered : filtered.slice(0, limit);
  const pattern = useFailurePattern();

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
      {pattern ? <PatternCallout pattern={pattern} /> : null}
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
          {showAll ? `Show top ${limit}` : `Show all ${filtered.length}`}
        </Button>
      ) : null}
    </Panel>
  );
}

/**
 * Ranked failure reasons. Magnitude is carried by bar length; only the top
 * group is in the failure red, the rest are muted, so the answer to "what is
 * the root cause" is the one coloured bar. Numbers are printed beside every bar.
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
          {reasons.map((r, i) => (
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
                  style={{ width: `${(r.count / max) * 100}%`, background: i === 0 ? "var(--series-2)" : "var(--bar-muted)" }}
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
  const start = useStartCase("tx-detail-title");

  if (!tx) {
    return (
      <Panel title="Transaction" morphKey="tx-detail">
        <EmptyState title="No transaction selected" hint={start ? PICK_HINT : "Choose Investigate on a row to load its detail."} action={start} />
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
  const start = useStartCase("event-timeline-title");

  if (!selectedTxId) {
    return (
      <Panel title="Timeline" morphKey="event-timeline">
        <EmptyState title="No transaction selected" hint={start ? PICK_HINT : undefined} action={start} />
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
  const start = useStartCase("related-events-title");

  if (!tx) {
    return (
      <Panel title="Related failures" morphKey="related-events">
        <EmptyState title="No transaction selected" hint={start ? PICK_HINT : undefined} action={start} />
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
  const start = useStartCase("resolution-actions-title");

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
        <EmptyState title="No transaction selected" hint={start ? PICK_HINT : "Pick a failure to act on it."} action={start} />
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
