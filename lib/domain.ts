import type { ComponentType } from "react";
import type { ComponentSpec, Density, IntentId } from "@/lib/schema";

/**
 * What a domain hands the shared planner and renderer. Everything here is
 * domain knowledge; nothing in lib/ or renderer/ knows which domain it serves.
 * A new domain is a folder under domains/ that exports one of these.
 */

export interface StageDef {
  id: string;
  title: string;
  /** Component ids, in the order the task is actually carried out. */
  components: string[];
}

export interface IntentDef {
  id: IntentId;
  label: string;
  /** Shown in the header and in the why-panel. */
  description: string;
  /** Weighted terms for the deterministic matcher. Stemmed on both sides. */
  keywords: Record<string, number>;
  /** Whole-phrase matches worth a bonus. */
  phrases: string[];
  /** The task broken into steps. Domain knowledge; the planner validates it. */
  flow: StageDef[];
}

export interface ComponentProps {
  density: Density;
  /** Set by the planner when raised contrast or large zoom makes charts unreadable. */
  preferTables?: boolean;
}

/** The pure part: enough for the planner, the matcher and the Morph Contract. */
export interface DomainModel {
  id: string;
  registry: ComponentSpec[];
  intents: IntentDef[];
  /** Used when free text matches nothing at all. */
  defaultIntent: IntentId;
}

/** The planner and matcher need nothing from React, so tests can import a model alone. */
export interface Domain extends DomainModel {
  /** The console's page heading. */
  title: string;
  components: Record<string, ComponentType<ComponentProps>>;
  /** Task buttons under the intent field, in order. The first one is the hero task. */
  scenarios: { id: IntentId; text: string }[];
  /** The scenario the console opens on. */
  start: { id: IntentId; text: string };
  placeholder: string;
  /** Data loading state for the console's loading and error messages. */
  useData: () => { status: "idle" | "loading" | "ready" | "error"; error?: string; load: () => Promise<void> | void };
  /** The guided tour, for domains that have one. */
  tour?: { investigate: { id: IntentId; text: string } };
  /**
   * Short findings shown on the step tabs, keyed by step id (for example the
   * root cause once a failure is open), so the steps read as a trail of what
   * was found. Optional; a hook so it can read the domain's own store.
   */
  useStepNotes?: () => Record<string, string>;
  /**
   * Called when the viewer asks for a task, just before the new layout renders.
   * A domain may open the obvious first item (the newest failure of the main
   * pattern, the dispute due soonest, the claim waiting longest), so the later
   * steps show something the moment they are opened. It changes what panels
   * show, never the layout, and it leaves an item the viewer already chose.
   */
  startTask?: (intentId: IntentId) => void;
  /** Optional link to another console, shown after the content. */
  crossLink?: { href: string; label: string };
}

export function findIntent(intents: IntentDef[], id: IntentId): IntentDef {
  const found = intents.find((i) => i.id === id);
  if (!found) throw new Error(`Unknown intent: ${id}`);
  return found;
}
