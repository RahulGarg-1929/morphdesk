"use client";

import type { ComponentRef } from "@/lib/schema";
import { useRendererDomain } from "./DomainContext";

/**
 * Renders one planned component. The planner decides density and emphasis;
 * the component itself never inspects the viewport.
 */
export function ComponentHost({ node, preferTables }: { node: ComponentRef; preferTables: boolean }) {
  const Component = useRendererDomain().components[node.id];
  if (!Component) return null;
  return (
    <div
      data-morph-host={node.id}
      data-emphasis={node.emphasis}
      className="min-w-0"
      style={{
        gridColumn: node.emphasis === "primary" ? "1 / -1" : undefined,
        // Lets a morph animate each panel from its old place to its new one.
        // Safe because invariant I7 places every component exactly once.
        viewTransitionName: `mk-${node.id}`,
      }}
    >
      <Component density={node.density} preferTables={preferTables} />
    </div>
  );
}
