"use client";

import { useMemo, useState } from "react";
import { Button, DataTable, EmptyState, Field, Panel, controlStyle } from "@/ui/primitives";
import { ROWS_PER_DENSITY } from "@/ui/density";
import { usePayments } from "../store";
import { toCsv } from "../lib/analysis";
import { clockUTC, failureLabel, money } from "../lib/format";
import type { ComponentProps } from "./overview";

/**
 * Global search. Also the escape hatch for anything the planner demoted to the
 * drawer: nothing is ever removed outright, so it stays reachable from here.
 */
export function GlobalSearch() {
  const data = usePayments((s) => s.data);
  const selectTx = usePayments((s) => s.selectTx);
  const [term, setTerm] = useState("");

  const matches = useMemo(() => {
    const q = term.trim().toLowerCase();
    if (q.length < 2 || !data) return [];
    return data.transactions
      .filter(
        (t) =>
          t.id.toLowerCase().includes(q) ||
          t.merchant.toLowerCase().includes(q) ||
          t.issuerBin.includes(q) ||
          t.gateway.toLowerCase().includes(q),
      )
      .slice(0, 6);
  }, [term, data]);

  return (
    <Panel title="Search" morphKey="global-search">
      <Field label="Find a transaction" id="global-search-input" hint="Transaction id, merchant, gateway or BIN.">
        <input
          id="global-search-input"
          type="search"
          value={term}
          onChange={(e) => setTerm(e.target.value)}
          aria-describedby="global-search-input-hint"
          className="w-full rounded-[var(--radius)] border"
          style={controlStyle}
        />
      </Field>
      <div aria-live="polite">
        {term.trim().length >= 2 ? (
          matches.length === 0 ? (
            <p style={{ fontSize: "var(--fs-small)", color: "var(--text-secondary)" }}>No matches.</p>
          ) : (
            <ul className="flex flex-col" style={{ gap: "calc(var(--gap) / 3)" }}>
              {matches.map((t) => (
                <li key={t.id}>
                  <Button variant="quiet" fullWidth onClick={() => void selectTx(t.id)}>
                    <span className="flex w-full items-baseline justify-between" style={{ gap: "var(--gap)" }}>
                      <span className="truncate">
                        {t.id} · {t.merchant}
                      </span>
                      <span className="tabular-nums shrink-0" style={{ color: "var(--text-secondary)" }}>
                        {money(t.amount)}
                      </span>
                    </span>
                  </Button>
                </li>
              ))}
            </ul>
          )
        ) : null}
      </div>
    </Panel>
  );
}

export function QuickExport() {
  const data = usePayments((s) => s.data);
  const logAction = usePayments((s) => s.logAction);
  const [note, setNote] = useState<string | null>(null);

  const download = () => {
    if (!data) return;
    const rows = data.transactions
      .filter((t) => t.status === "failed")
      .map((t) => ({
        id: t.id,
        time: t.ts,
        gateway: t.gateway,
        bin: t.issuerBin,
        merchant: t.merchant,
        amount: t.amount,
        reason: failureLabel(t.failureCode),
        attempts: t.attempts,
      }));
    const blob = new Blob([toCsv(rows)], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "failed-transactions.csv";
    a.click();
    URL.revokeObjectURL(url);
    logAction("Exported failed transactions", `${rows.length} rows`);
    setNote(`Exported ${rows.length} rows.`);
  };

  return (
    <Panel title="Export" morphKey="quick-export">
      <Button onClick={download} disabled={!data}>
        Download failures as CSV
      </Button>
      <p aria-live="polite" style={{ fontSize: "var(--fs-small)", color: "var(--text-secondary)" }}>
        {note ?? "Exports the currently loaded failures."}
      </p>
    </Panel>
  );
}

export function ActionLog({ density }: ComponentProps) {
  const actionLog = usePayments((s) => s.actionLog);

  return (
    <Panel title="Action log" subtitle={`${actionLog.length} actions this session`} morphKey="action-log">
      {actionLog.length === 0 ? (
        <EmptyState title="No actions yet" hint="Retries, contacts and resolutions are recorded here." />
      ) : (
        <DataTable
          caption="Actions taken in this session"
          rows={actionLog.slice(0, ROWS_PER_DENSITY[density])}
          rowKey={(a) => a.id}
          columns={[
            { key: "ts", header: "Time", render: (a) => clockUTC(a.ts) },
            { key: "action", header: "Action", render: (a) => a.action },
            { key: "subject", header: "Subject", render: (a) => a.subject },
          ]}
        />
      )}
    </Panel>
  );
}
