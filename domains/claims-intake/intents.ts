import type { IntentDef } from "@/lib/domain";

export const CLAIMS_INTENT_IDS = ["claims_overview", "triage_claim"] as const;

/**
 * Two tasks, mirroring payments-ops: a monitoring view, and a step-by-step job
 * the interface restructures itself around.
 */
export const CLAIMS_INTENTS: IntentDef[] = [
  {
    id: "triage_claim",
    label: "Triage a new claim",
    description: "Take a new claim from the queue to a decision: details, documents, risk, route.",
    keywords: {
      triag: 2.5, assess: 2, decid: 2, review: 1.5, document: 1.5, missing: 1.2, fraud: 1.5,
      risk: 1.5, approv: 1.5, fast: 1, adjust: 1.5, process: 1.2, new: 0.8, claim: 0.5,
    },
    phrases: ["triage a", "new claim", "fast track", "missing documents", "review a claim"],
    flow: [
      { id: "pick", title: "Pick a claim", components: ["claims-queue"] },
      { id: "check", title: "Check details and documents", components: ["claim-detail", "document-checklist"] },
      { id: "risk", title: "Risk signals", components: ["risk-signals"] },
      { id: "decide", title: "Decide", components: ["triage-decision"] },
    ],
  },
  {
    id: "claims_overview",
    label: "See the claims queue",
    description: "The intake desk at a glance: what is waiting, what is stuck, what was decided.",
    keywords: {
      overview: 2, queue: 1.5, backlog: 2, everyth: 1.5, all: 1, summar: 1.5, glanc: 1.5,
      monitor: 2, waiting: 1.5, status: 1.2, dashboard: 2,
    },
    phrases: ["show me everything", "at a glance", "claims queue", "how many claims"],
    flow: [
      { id: "overview", title: "Overview", components: ["intake-summary", "claims-queue", "recent-decisions"] },
    ],
  },
];

export const CLAIMS_DEFAULT_INTENT = "claims_overview";
