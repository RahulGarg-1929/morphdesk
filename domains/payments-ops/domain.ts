"use client";

import type { Domain } from "@/lib/domain";
import { COMPONENTS, REGISTRY } from "./registry";
import { DEFAULT_INTENT, INTENTS } from "./intents";
import { usePayments } from "./store";

function usePaymentsData() {
  const status = usePayments((s) => s.status);
  const error = usePayments((s) => s.error);
  const load = usePayments((s) => s.load);
  return { status, error, load };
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
  tour: { investigate: { id: "investigate_failures", text: "Investigate today's failed transactions" } },
};
