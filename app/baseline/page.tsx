"use client";

import { useEffect } from "react";
import { REGISTRY } from "@/domains/payments-ops/registry";
import { usePayments } from "@/domains/payments-ops/store";
import { ComponentHost } from "@/renderer/ComponentHost";

const FULL_WIDTH = new Set(["kpi-strip", "failed-tx-table"]);

/**
 * The benchmark baseline: a conventional ops dashboard built from exactly the
 * same components, primitives and data as MorphDesk, with every panel on one
 * page at a fixed density. It is responsive (the grid reflows on small
 * screens) but not adaptive: no planner, no intent, no needs.
 *
 * It is deliberately not a strawman: everything the task needs is on it.
 */
export default function BaselinePage() {
  const load = usePayments((s) => s.load);
  const status = usePayments((s) => s.status);
  useEffect(() => {
    void load();
  }, [load]);

  const panels = REGISTRY.filter((s) => s.region !== "global");
  const globals = REGISTRY.filter((s) => s.region === "global");

  return (
    <div data-density="comfortable" data-ready={status === "ready" ? "true" : "false"} className="flex min-h-full flex-col">
      <a href="#baseline-main" className="mdk-skip-link">
        Skip to content
      </a>
      <header className="border-b" style={{ background: "var(--surface-1)", borderColor: "var(--border)", padding: "var(--pad)" }}>
        <div className="mx-auto flex max-w-7xl flex-wrap items-baseline justify-between" style={{ gap: "var(--gap)" }}>
          <div>
            <h1 className="font-semibold tracking-tight" style={{ fontSize: "calc(var(--fs) * 1.25)" }}>
              Payments operations
            </h1>
            <p style={{ fontSize: "var(--fs-small)", color: "var(--text-secondary)" }}>
              Fixed dashboard, all {panels.length + globals.length} panels. (Benchmark baseline.)
            </p>
          </div>
        </div>
      </header>
      <div className="mx-auto flex w-full max-w-7xl flex-1 flex-col" style={{ padding: "var(--pad)", gap: "var(--gap)" }}>
        <aside aria-label="Tools" className="grid" style={{ gap: "var(--gap)", gridTemplateColumns: "repeat(auto-fit, minmax(260px, 1fr))" }}>
          {globals.map((s) => (
            <ComponentHost key={s.id} node={{ id: s.id, density: "comfortable", emphasis: "normal" }} preferTables={false} />
          ))}
        </aside>
        <main
          id="baseline-main"
          tabIndex={-1}
          className="grid"
          style={{ gap: "var(--gap)", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 360px), 1fr))", gridAutoFlow: "dense" }}
        >
          {panels.map((s) => (
            <ComponentHost
              key={s.id}
              // Full width for the two panels a real team would give it to; in a
              // third of the page they overflow, which would make the baseline
              // look worse than a fair one.
              node={{ id: s.id, density: "comfortable", emphasis: FULL_WIDTH.has(s.id) ? "primary" : "normal" }}
              preferTables={false}
            />
          ))}
        </main>
      </div>
    </div>
  );
}
