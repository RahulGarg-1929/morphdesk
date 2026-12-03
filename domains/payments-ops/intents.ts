import type { IntentId } from "@/lib/schema";

export interface StageDef {
  id: string;
  title: string;
  /** Component ids, in the order the task is actually carried out. */
  components: string[];
}

export interface IntentDef {
  id: IntentId;
  label: string;
  /** Shown on the scenario chip and in the why-panel. */
  description: string;
  /** Weighted terms for the deterministic matcher. Stemmed on both sides. */
  keywords: Record<string, number>;
  /** Whole-phrase matches worth a bonus. */
  phrases: string[];
  /** The task broken into steps. Domain knowledge; the planner validates it. */
  flow: StageDef[];
}

/**
 * The intent catalogue for this domain. A new domain ships its own catalogue
 * and registry; the planner is unchanged.
 *
 * investigate_failures is deliberately the brief's own worked example:
 * Failed Transactions -> Root Cause -> Related Events -> Resolution.
 */
export const INTENTS: IntentDef[] = [
  {
    id: "investigate_failures",
    label: "Investigate failed transactions",
    description: "Work from the failures to a root cause, the blast radius, and a fix.",
    keywords: {
      investigat: 2, failed: 2, failur: 2, declin: 1.5, error: 1.5, broken: 1.5,
      "root": 1.5, caus: 1.5, why: 1.2, debug: 1.5, timeout: 1.2, transact: 0.5, payment: 0.5, issue: 1,
    },
    phrases: ["failed transactions", "root cause", "why did", "payment failed", "not going through"],
    flow: [
      { id: "failures", title: "Failed transactions", components: ["failed-tx-table"] },
      { id: "cause", title: "Root cause", components: ["failure-reasons", "tx-detail", "event-timeline"] },
      { id: "blast", title: "Related events", components: ["related-events"] },
      { id: "fix", title: "Resolution", components: ["resolution-actions"] },
    ],
  },
  {
    id: "monitor_overview",
    label: "Monitor everything",
    description: "The full operational picture: volume, authorisation rate, alerts.",
    keywords: {
      monitor: 2, overview: 2, dashboard: 2, everyth: 1.5, all: 1, health: 1.5,
      status: 1.2, today: 0.8, summar: 1.5, glanc: 1.5, volum: 1, rate: 0.8,
    },
    phrases: ["how are we doing", "show me everything", "at a glance", "overall health"],
    flow: [
      {
        id: "overview",
        title: "Overview",
        components: ["kpi-strip", "volume-trend", "alerts-feed", "failed-tx-table", "settlements-list", "disputes-queue"],
      },
    ],
  },
  {
    id: "reconcile_settlement",
    label: "Reconcile settlements",
    description: "Compare expected against received and export the gaps.",
    keywords: {
      reconcil: 2.5, settl: 2.5, payout: 2, batch: 1.5, mismatch: 2, match: 1.2,
      ledger: 1.5, bank: 1.2, short: 1.2, expect: 1, receiv: 1, export: 1,
    },
    phrases: ["settlement mismatch", "does not match", "reconcile the", "money missing"],
    flow: [
      { id: "batches", title: "Settlement batches", components: ["settlements-list"] },
      { id: "gaps", title: "Mismatches", components: ["settlement-recon"] },
      { id: "export", title: "Export", components: ["quick-export"] },
    ],
  },
  {
    id: "handle_dispute",
    label: "Handle a dispute",
    description: "Work the dispute queue and prepare evidence before the due date.",
    keywords: {
      disput: 2.5, chargeback: 2.5, eviden: 2, claim: 1.5, fraud: 1.2, refund: 1.2,
      respond: 1.5, repres: 1.5, due: 0.8, custom: 0.8,
    },
    phrases: ["respond to a dispute", "chargeback evidence", "fight the claim"],
    flow: [
      { id: "queue", title: "Open disputes", components: ["disputes-queue"] },
      { id: "evidence", title: "Evidence", components: ["dispute-evidence"] },
      { id: "submit", title: "Resolution", components: ["resolution-actions"] },
    ],
  },
  {
    id: "triage_alerts",
    label: "Triage alerts",
    description: "Start from what fired and decide what actually needs attention.",
    keywords: {
      alert: 2.5, triag: 2.5, page: 1.5, incid: 2, critic: 1.8, urgent: 1.8,
      fire: 1.2, warn: 1.5, oncall: 2, wrong: 1.2,
    },
    phrases: ["what is on fire", "what fired", "anything critical", "whats wrong"],
    flow: [
      { id: "alerts", title: "Alerts", components: ["alerts-feed"] },
      { id: "affected", title: "Affected transactions", components: ["failed-tx-table"] },
      { id: "cause", title: "Root cause", components: ["failure-reasons"] },
    ],
  },
];

export const DEFAULT_INTENT: IntentId = "monitor_overview";

export function getIntentDef(id: IntentId): IntentDef {
  const found = INTENTS.find((i) => i.id === id);
  if (!found) throw new Error(`Unknown intent: ${id}`);
  return found;
}
