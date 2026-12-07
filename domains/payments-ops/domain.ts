"use client";

import type { Domain } from "@/lib/domain";
import { COMPONENTS, REGISTRY } from "./registry";
import { DEFAULT_INTENT, INTENTS } from "./intents";
import { usePayments } from "./store";
import { useMemo } from "react";
import { dominantFailurePattern, failureBreakdown, openDisputesByDue, relatedFailures } from "./lib/analysis";
import { failureLabel, percent } from "./lib/format";

function usePaymentsData() {
  const status = usePayments((s) => s.status);
  const error = usePayments((s) => s.error);
  const load = usePayments((s) => s.load);
  return { status, error, load };
}

/** What the investigation has found so far, for the step tabs. Empty until a failure is open. */
function usePaymentsStepNotes(): Record<string, string> {
  const data = usePayments((s) => s.data);
  const selectedTxId = usePayments((s) => s.selectedTxId);
  return useMemo((): Record<string, string> => {
    const tx = data?.transactions.find((t) => t.id === selectedTxId);
    if (!data || !tx || tx.status !== "failed" || !tx.failureCode) return {};
    const reason = failureBreakdown(data.transactions).find((r) => r.code === tx.failureCode);
    const related = relatedFailures(data.transactions, tx).length;
    return {
      failures: `${tx.gateway} · BIN ${tx.issuerBin}`,
      cause: reason ? `${failureLabel(tx.failureCode)} ${percent(reason.share, 0)}` : failureLabel(tx.failureCode),
      blast: `${related} related`,
    };
  }, [data, selectedTxId]);
}

/**
 * Asking to investigate opens the newest failure of the main pattern, and
 * asking to respond to a dispute opens the one due soonest, so Root cause,
 * Related events, Resolution and Evidence are never empty on arrival. The
 * pattern callout in step 1 says which failure is open; any row switches it.
 */
function startPaymentsTask(intentId: string): void {
  const s = usePayments.getState();
  if (!s.data) return;
  if (intentId === "investigate_failures" && !s.selectedTxId) {
    const pattern = dominantFailurePattern(s.data.transactions);
    if (pattern) void s.selectTx(pattern.latestId);
  }
  if (intentId === "handle_dispute" && !s.selectedDisputeId) {
    const next = openDisputesByDue(s.data.disputes)[0];
    if (next) s.selectDispute(next.id);
  }
}

/** Everything the shared console needs to run this domain. */
export const PAYMENTS_DOMAIN: Domain = {
  id: "payments-ops",
  title: "MorphDesk",
  registry: REGISTRY,
  intents: INTENTS,
  defaultIntent: DEFAULT_INTENT,
  components: COMPONENTS,
  scenarios: [
    { id: "investigate_failures", text: "Investigate today's failed transactions" },
    { id: "monitor_overview", text: "Show me everything" },
    { id: "reconcile_settlement", text: "Reconcile settlements" },
    { id: "handle_dispute", text: "Respond to a dispute" },
    { id: "triage_alerts", text: "What is on fire?" },
  ],
  start: { id: "monitor_overview", text: "Show me everything" },
  placeholder: "Investigate today's failed transactions",
  useData: usePaymentsData,
  useStepNotes: usePaymentsStepNotes,
  startTask: startPaymentsTask,
  tour: { investigate: { id: "investigate_failures", text: "Investigate today's failed transactions" } },
};
