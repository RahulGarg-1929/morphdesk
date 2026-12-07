"use client";

import type { Domain } from "@/lib/domain";
import { CLAIMS_COMPONENTS, CLAIMS_REGISTRY } from "./registry";
import { CLAIMS_DEFAULT_INTENT, CLAIMS_INTENTS } from "./intents";
import { useClaims, useClaimsData } from "./store";

/**
 * Asking to triage opens the claim that has waited longest and has no
 * decision yet (the queue is already in that order), so the later steps show
 * it at once. Any "Open" in the queue switches to another claim.
 */
function startClaimsTask(intentId: string): void {
  const s = useClaims.getState();
  if (intentId !== "triage_claim" || s.selectedClaimId || !s.data) return;
  const next = s.data.claims.find((c) => !s.decisions.some((d) => d.claimId === c.id));
  if (next) s.selectClaim(next.id);
}

/** Claims intake: the second domain, on the same planner, contract and console. */
export const CLAIMS_DOMAIN: Domain = {
  id: "claims-intake",
  title: "MorphDesk · Claims intake",
  registry: CLAIMS_REGISTRY,
  intents: CLAIMS_INTENTS,
  defaultIntent: CLAIMS_DEFAULT_INTENT,
  components: CLAIMS_COMPONENTS,
  scenarios: [
    { id: "triage_claim", text: "Triage a new claim" },
    { id: "claims_overview", text: "Show me the claims queue" },
  ],
  start: { id: "claims_overview", text: "Show me the claims queue" },
  placeholder: "Triage a new claim",
  useData: useClaimsData,
  startTask: startClaimsTask,
  crossLink: { href: "/", label: "Open the payments console" },
};
