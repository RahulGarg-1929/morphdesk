"use client";

import type { Domain } from "@/lib/domain";
import { CLAIMS_COMPONENTS, CLAIMS_REGISTRY } from "./registry";
import { CLAIMS_DEFAULT_INTENT, CLAIMS_INTENTS } from "./intents";
import { useClaimsData } from "./store";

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
  crossLink: { href: "/", label: "Open the payments console" },
};
