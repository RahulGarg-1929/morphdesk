import type { ComponentType } from "react";
import { ComponentSpecSchema, type ComponentSpec } from "@/lib/schema";
import type { ComponentProps } from "./components/overview";
import { AlertsFeed, KpiStrip, VolumeTrend } from "./components/overview";
import {
  EventTimeline,
  FailedTxTable,
  FailureReasons,
  RelatedEvents,
  ResolutionActions,
  TxDetail,
} from "./components/failures";
import { SettlementRecon, SettlementsList } from "./components/settlements";
import { DisputeEvidence, DisputesQueue } from "./components/disputes";
import { ActionLog, GlobalSearch, QuickExport } from "./components/globals";

/**
 * The registry is the planner's only knowledge of this domain. A new domain is
 * a new folder with its own registry plus components: no planner changes.
 *
 * `provides` / `requires` form the capability DAG the planner orders stages by.
 * `requiredFor` is a hard constraint: those components can never be dropped for
 * that intent, which is invariant I1.
 */
export const REGISTRY: ComponentSpec[] = [
  {
    id: "kpi-strip",
    // Not "today": the KPIs cover the most recent 500 transactions.
    title: "At a glance",
    region: "primary",
    provides: ["kpis"],
    requires: [],
    relevance: { monitor_overview: 1, investigate_failures: 0.3, triage_alerts: 0.5 },
    requiredFor: ["monitor_overview"],
    cost: 1,
    interactiveCount: 0,
    densities: ["compact", "comfortable", "spacious"],
  },
  {
    id: "volume-trend",
    title: "Volume by hour",
    region: "primary",
    provides: ["volume-trend"],
    requires: [],
    relevance: { monitor_overview: 0.9, investigate_failures: 0.4, triage_alerts: 0.4 },
    requiredFor: ["monitor_overview"],
    cost: 2,
    interactiveCount: 1,
    densities: ["compact", "comfortable", "spacious"],
  },
  {
    id: "failed-tx-table",
    title: "Failed transactions",
    region: "primary",
    provides: ["failed-tx-list", "selected-tx"],
    requires: [],
    relevance: { investigate_failures: 1, monitor_overview: 0.4, triage_alerts: 0.7 },
    requiredFor: ["investigate_failures"],
    cost: 3,
    interactiveCount: 4,
    densities: ["compact", "comfortable", "spacious"],
  },
  {
    id: "failure-reasons",
    title: "Root cause",
    region: "primary",
    provides: ["root-cause"],
    requires: ["failed-tx-list"],
    relevance: { investigate_failures: 0.9, triage_alerts: 0.6, monitor_overview: 0.3 },
    requiredFor: ["investigate_failures"],
    cost: 2,
    interactiveCount: 0,
    densities: ["compact", "comfortable", "spacious"],
  },
  {
    id: "tx-detail",
    title: "Transaction detail",
    region: "primary",
    provides: ["tx-detail"],
    requires: ["selected-tx"],
    relevance: { investigate_failures: 0.85 },
    requiredFor: ["investigate_failures"],
    cost: 3,
    interactiveCount: 0,
    densities: ["compact", "comfortable", "spacious"],
  },
  {
    id: "event-timeline",
    title: "Timeline",
    region: "context",
    provides: ["timeline"],
    requires: ["selected-tx"],
    relevance: { investigate_failures: 0.7 },
    requiredFor: [],
    cost: 2,
    interactiveCount: 0,
    densities: ["compact", "comfortable", "spacious"],
  },
  {
    id: "related-events",
    title: "Related failures",
    region: "primary",
    provides: ["related-failures"],
    requires: ["selected-tx"],
    relevance: { investigate_failures: 0.8 },
    requiredFor: ["investigate_failures"],
    cost: 3,
    interactiveCount: 2,
    densities: ["compact", "comfortable", "spacious"],
  },
  {
    id: "resolution-actions",
    title: "Resolution",
    region: "primary",
    provides: ["resolution"],
    requires: ["selected-tx"],
    // Retry / contact issuer / mark resolved act on a failed payment, not on a
    // dispute, so they are not part of the dispute task (a dispute is answered
    // with evidence). Until Dec 8 they were, which pulled the failures table
    // into the dispute's Evidence step and ended it on "No transaction selected".
    relevance: { investigate_failures: 0.9 },
    requiredFor: ["investigate_failures"],
    cost: 2,
    interactiveCount: 3,
    densities: ["compact", "comfortable", "spacious"],
    destructive: true,
  },
  {
    id: "settlements-list",
    title: "Settlement batches",
    region: "primary",
    provides: ["settlement-list"],
    requires: [],
    relevance: { reconcile_settlement: 1, monitor_overview: 0.3 },
    requiredFor: ["reconcile_settlement"],
    cost: 3,
    interactiveCount: 0,
    densities: ["compact", "comfortable", "spacious"],
  },
  {
    id: "settlement-recon",
    title: "Reconciliation",
    region: "primary",
    provides: ["reconciliation"],
    requires: ["settlement-list"],
    relevance: { reconcile_settlement: 0.95 },
    requiredFor: ["reconcile_settlement"],
    cost: 3,
    interactiveCount: 0,
    densities: ["compact", "comfortable", "spacious"],
  },
  {
    id: "disputes-queue",
    title: "Disputes",
    region: "primary",
    provides: ["dispute-list", "selected-dispute"],
    requires: [],
    relevance: { handle_dispute: 1, monitor_overview: 0.3 },
    requiredFor: ["handle_dispute"],
    cost: 3,
    interactiveCount: 2,
    densities: ["compact", "comfortable", "spacious"],
  },
  {
    id: "dispute-evidence",
    title: "Evidence",
    region: "primary",
    provides: ["dispute-evidence"],
    requires: ["selected-dispute"],
    relevance: { handle_dispute: 0.9 },
    requiredFor: ["handle_dispute"],
    cost: 4,
    interactiveCount: 2,
    densities: ["compact", "comfortable", "spacious"],
  },
  {
    id: "alerts-feed",
    title: "Alerts",
    region: "secondary",
    provides: ["alerts"],
    requires: [],
    relevance: { triage_alerts: 1, monitor_overview: 0.7, investigate_failures: 0.4 },
    requiredFor: ["triage_alerts"],
    cost: 2,
    interactiveCount: 0,
    densities: ["compact", "comfortable", "spacious"],
  },
  {
    id: "global-search",
    title: "Search",
    region: "global",
    provides: ["search"],
    requires: [],
    relevance: {},
    requiredFor: [],
    cost: 1,
    interactiveCount: 1,
    densities: ["compact", "comfortable", "spacious"],
  },
  {
    id: "quick-export",
    title: "Export",
    region: "global",
    provides: ["export"],
    requires: [],
    relevance: { reconcile_settlement: 0.5 },
    requiredFor: [],
    cost: 1,
    interactiveCount: 1,
    densities: ["compact", "comfortable", "spacious"],
  },
  {
    id: "action-log",
    title: "Action log",
    region: "global",
    provides: ["audit"],
    requires: [],
    relevance: { investigate_failures: 0.3, handle_dispute: 0.4 },
    requiredFor: [],
    cost: 1,
    interactiveCount: 0,
    densities: ["compact", "comfortable", "spacious"],
  },
];

/** id -> React component. Must stay in step with REGISTRY; a test asserts that. */
export const COMPONENTS: Record<string, ComponentType<ComponentProps>> = {
  "kpi-strip": KpiStrip,
  "volume-trend": VolumeTrend,
  "failed-tx-table": FailedTxTable,
  "failure-reasons": FailureReasons,
  "tx-detail": TxDetail,
  "event-timeline": EventTimeline,
  "related-events": RelatedEvents,
  "resolution-actions": ResolutionActions,
  "settlements-list": SettlementsList,
  "settlement-recon": SettlementRecon,
  "disputes-queue": DisputesQueue,
  "dispute-evidence": DisputeEvidence,
  "alerts-feed": AlertsFeed,
  "global-search": GlobalSearch,
  "quick-export": QuickExport,
  "action-log": ActionLog,
};

export function getSpec(id: string): ComponentSpec | undefined {
  return REGISTRY.find((c) => c.id === id);
}

/** Throws on a malformed registry, so a bad edit fails fast rather than at render. */
export function validateRegistry(specs: ComponentSpec[] = REGISTRY): ComponentSpec[] {
  return specs.map((s) => ComponentSpecSchema.parse(s));
}
