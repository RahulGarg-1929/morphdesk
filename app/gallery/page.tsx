"use client";

import { useEffect, useState } from "react";
import type { Density } from "@/lib/schema";
import { Button } from "@/ui/primitives";
import { COMPONENTS, REGISTRY } from "@/domains/payments-ops/registry";
import { usePayments } from "@/domains/payments-ops/store";

const DENSITIES: Density[] = ["compact", "comfortable", "spacious"];

/**
 * Component gallery: every registry component at every density.
 * Not part of the product flow — it exists so each component can be reviewed
 * and scanned for accessibility problems on its own, before the planner
 * composes them.
 */
export default function GalleryPage() {
  const load = usePayments((s) => s.load);
  const status = usePayments((s) => s.status);
  const error = usePayments((s) => s.error);
  const [density, setDensity] = useState<Density>("comfortable");
  const [highContrast, setHighContrast] = useState(false);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <div
      data-density={density}
      data-contrast={highContrast ? "high" : undefined}
      data-ready={status === "ready" ? "true" : "false"}
      className="min-h-full"
    >
      <a href="#gallery-main" className="mdk-skip-link">
        Skip to components
      </a>

      <header
        className="sticky top-0 z-10 border-b"
        style={{ background: "var(--surface-1)", borderColor: "var(--border)", padding: "var(--pad)" }}
      >
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between" style={{ gap: "var(--gap)" }}>
          <div>
            <h1 className="font-semibold tracking-tight" style={{ fontSize: "calc(var(--fs) * 1.2)" }}>
              Component gallery
            </h1>
            <p style={{ fontSize: "var(--fs-small)", color: "var(--text-secondary)" }}>
              {REGISTRY.length} components · synthetic data
            </p>
          </div>
          <div className="flex flex-wrap items-center" style={{ gap: "calc(var(--gap) / 2)" }}>
            <fieldset className="flex flex-wrap items-center" style={{ gap: "calc(var(--gap) / 2)" }}>
              <legend className="mdk-visually-hidden">Density</legend>
              {DENSITIES.map((d) => (
                <Button key={d} variant={d === density ? "primary" : "secondary"} ariaPressed={d === density} onClick={() => setDensity(d)}>
                  {d}
                </Button>
              ))}
            </fieldset>
            <Button ariaPressed={highContrast} onClick={() => setHighContrast((v) => !v)}>
              {highContrast ? "Raised contrast: on" : "Raised contrast: off"}
            </Button>
          </div>
        </div>
      </header>

      <main id="gallery-main" className="mx-auto max-w-6xl" style={{ padding: "var(--pad)" }}>
        {status === "error" ? (
          <p role="alert" style={{ color: "var(--status-critical-ink)" }}>
            Could not load data: {error}
          </p>
        ) : null}
        {status !== "ready" ? (
          <p aria-live="polite" style={{ color: "var(--text-secondary)" }}>
            Loading synthetic data…
          </p>
        ) : (
          <div className="flex flex-col" style={{ gap: "calc(var(--gap) * 2)" }}>
            {REGISTRY.map((spec) => {
              const Component = COMPONENTS[spec.id];
              return (
                <section key={spec.id} aria-label={`${spec.title} component`} className="flex flex-col" style={{ gap: "calc(var(--gap) / 2)" }}>
                  <p className="font-mono" style={{ fontSize: "var(--fs-small)", color: "var(--text-secondary)" }}>
                    {spec.id} · cost {spec.cost} · {spec.interactiveCount} controls
                  </p>
                  <Component density={density} />
                </section>
              );
            })}
          </div>
        )}
      </main>
    </div>
  );
}
