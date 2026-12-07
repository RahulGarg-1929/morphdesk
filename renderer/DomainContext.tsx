"use client";

import { createContext, useContext, type ComponentType } from "react";
import type { ComponentSpec } from "@/lib/schema";
import type { ComponentProps } from "@/lib/domain";
import { COMPONENTS, REGISTRY } from "@/domains/payments-ops/registry";

/**
 * Which domain's components the renderer draws. The renderer itself is
 * domain-blind: it looks components up here by the ids the plan names.
 * Defaults to payments-ops, so pages that render it directly (gallery,
 * baseline) need no provider.
 */
export interface RendererDomain {
  components: Record<string, ComponentType<ComponentProps>>;
  registry: ComponentSpec[];
  /** See Domain.useStepNotes. */
  useStepNotes?: () => Record<string, string>;
}

const DomainContext = createContext<RendererDomain>({ components: COMPONENTS, registry: REGISTRY });

export const DomainProvider = DomainContext.Provider;

export function useRendererDomain(): RendererDomain {
  return useContext(DomainContext);
}

const NO_NOTES: Record<string, string> = {};
function useNoNotes(): Record<string, string> {
  return NO_NOTES;
}

/** Findings to show on the step tabs; empty for domains that have none. */
export function useStepNotes(): Record<string, string> {
  const { useStepNotes: useNotes = useNoNotes } = useRendererDomain();
  return useNotes();
}

/** Display title of a component in the current domain. */
export function useTitleOf(): (id: string) => string {
  const { registry } = useRendererDomain();
  return (id) => registry.find((s) => s.id === id)?.title ?? id;
}
