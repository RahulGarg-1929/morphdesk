import type { ComponentType } from "react";
import { ComponentSpecSchema, type ComponentSpec } from "@/lib/schema";
import type { ComponentProps } from "@/lib/domain";
import {
  ClaimDetail,
  ClaimsQueue,
  ClaimsSearch,
  DocumentChecklist,
  IntakeSummary,
  RecentDecisions,
  RiskSignals,
  TriageDecision,
} from "./components";

/**
 * The planner's only knowledge of claims intake. Same schema and same planner
 * as payments-ops; nothing in lib/ or renderer/ was written for this domain.
 *
 * One convention shared with payments-ops: at the highest cognitive need the
 * planner keeps only the global component with id "global-search" on screen,
 * so this domain's search uses that id.
 */
export const CLAIMS_REGISTRY: ComponentSpec[] = [
  {
    id: "intake-summary",
    title: "Intake at a glance",
    region: "primary",
    provides: ["intake-kpis"],
    requires: [],
    relevance: { claims_overview: 1, triage_claim: 0.3 },
    requiredFor: ["claims_overview"],
    cost: 1,
    interactiveCount: 0,
    densities: ["compact", "comfortable", "spacious"],
  },
  {
    id: "claims-queue",
    title: "New claims",
    region: "primary",
    provides: ["claim-list", "selected-claim"],
    requires: [],
    relevance: { triage_claim: 1, claims_overview: 0.8 },
    requiredFor: ["triage_claim"],
    cost: 3,
    interactiveCount: 4,
    densities: ["compact", "comfortable", "spacious"],
  },
  {
    id: "claim-detail",
    title: "Claim details",
    region: "primary",
    provides: ["claim-facts"],
    requires: ["selected-claim"],
    relevance: { triage_claim: 0.9, claims_overview: 0.3 },
    requiredFor: [],
    cost: 2,
    interactiveCount: 0,
    densities: ["compact", "comfortable", "spacious"],
  },
  {
    id: "document-checklist",
    title: "Documents",
    region: "primary",
    provides: ["doc-status"],
    requires: ["selected-claim"],
    relevance: { triage_claim: 0.9, claims_overview: 0.2 },
    requiredFor: [],
    cost: 2,
    interactiveCount: 1,
    densities: ["compact", "comfortable", "spacious"],
  },
  {
    id: "risk-signals",
    title: "Risk signals",
    region: "secondary",
    provides: ["risk-flags"],
    requires: ["selected-claim"],
    relevance: { triage_claim: 0.8, claims_overview: 0.2 },
    requiredFor: [],
    cost: 2,
    interactiveCount: 0,
    densities: ["compact", "comfortable", "spacious"],
  },
  {
    id: "triage-decision",
    title: "Decision",
    region: "primary",
    provides: ["decision"],
    requires: ["claim-facts", "doc-status", "risk-flags"],
    relevance: { triage_claim: 1 },
    requiredFor: ["triage_claim"],
    cost: 3,
    interactiveCount: 4,
    densities: ["compact", "comfortable", "spacious"],
    // Routing a claim (above all, fast-tracking a payout) needs a confirm step
    // and may never be the first thing in a task (invariant I5).
    destructive: true,
  },
  {
    id: "recent-decisions",
    title: "Recent decisions",
    region: "secondary",
    provides: ["decision-log"],
    requires: [],
    relevance: { claims_overview: 0.7, triage_claim: 0.4 },
    requiredFor: [],
    cost: 1,
    interactiveCount: 0,
    densities: ["compact", "comfortable", "spacious"],
  },
  {
    id: "global-search",
    title: "Find a claim",
    region: "global",
    provides: ["search"],
    requires: [],
    relevance: { claims_overview: 0.5, triage_claim: 0.5 },
    requiredFor: [],
    cost: 1,
    interactiveCount: 1,
    densities: ["compact", "comfortable", "spacious"],
  },
];

/** id -> React component. Must stay in step with CLAIMS_REGISTRY; a test asserts that. */
export const CLAIMS_COMPONENTS: Record<string, ComponentType<ComponentProps>> = {
  "intake-summary": IntakeSummary,
  "claims-queue": ClaimsQueue,
  "claim-detail": ClaimDetail,
  "document-checklist": DocumentChecklist,
  "risk-signals": RiskSignals,
  "triage-decision": TriageDecision,
  "recent-decisions": RecentDecisions,
  "global-search": ClaimsSearch,
};

/** Throws on a malformed registry, so a bad edit fails fast rather than at render. */
export function validateClaimsRegistry(specs: ComponentSpec[] = CLAIMS_REGISTRY): ComponentSpec[] {
  return specs.map((s) => ComponentSpecSchema.parse(s));
}
