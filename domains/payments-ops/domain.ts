"use client";

import type { Domain } from "@/lib/domain";
import { COMPONENTS, REGISTRY } from "./registry";
import { DEFAULT_INTENT, INTENTS } from "./intents";
import { usePayments } from "./store";
import { useMemo } from "react";
import { failureBreakdown, relatedFailures } from "./lib/analysis";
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
  tour: { investigate: { id: "investigate_failures", text: "Investigate today's failed transactions" } },
};
