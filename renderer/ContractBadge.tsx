"use client";

import { useState } from "react";
import { Button } from "@/ui/primitives";
import type { Check, ContractResult } from "@/lib/planner/validate";

/**
 * The Morph Contract badge. Counts only rules that actually ran, so it can
 * never overstate: I10 appears once there is something to undo.
 */
export function ContractBadge({ contract, extra }: { contract: ContractResult; extra?: Check | null }) {
  const [open, setOpen] = useState(false);
  const checks = extra ? [...contract.checks, extra] : contract.checks;
  const passed = checks.filter((c) => c.ok).length;
  const ok = passed === checks.length;

  return (
    <div className="relative">
      <Button variant={ok ? "good" : "bad"} onClick={() => setOpen((v) => !v)} ariaPressed={open}>
        <span
          aria-hidden="true"
          className="inline-flex items-center justify-center rounded-full"
          style={{ width: 18, height: 18, fontSize: 11, background: "currentColor" }}
        >
          <span style={{ color: ok ? "var(--status-good-tint)" : "var(--status-critical-tint)" }}>{ok ? "✓" : "✕"}</span>
        </span>
        <span style={{ marginInlineStart: 6 }}>
          {passed}/{checks.length} safety checks
        </span>
      </Button>
      {open ? (
        <div
          className="mdk-raised mdk-reveal absolute right-0 z-20 origin-top-right mt-2 w-[min(28rem,90vw)] rounded-[calc(var(--radius)+4px)] border"
          style={{ background: "var(--surface-1)", borderColor: "transparent", padding: "var(--pad)" }}
        >
          <h2 className="font-semibold" style={{ fontSize: "var(--fs)" }}>
            Morph Contract
          </h2>
          <p style={{ fontSize: "var(--fs-small)", color: "var(--text-secondary)" }}>
            Checked before this layout was allowed to render. A layout that fails is never shown.
          </p>
          <ul className="mt-2 flex flex-col" style={{ gap: "calc(var(--gap) / 3)" }}>
            {checks.map((c) => (
              <li key={c.id} className="flex items-baseline" style={{ gap: "8px", fontSize: "var(--fs-small)" }}>
                <span aria-hidden="true" style={{ color: c.ok ? "var(--status-good)" : "var(--status-critical)" }}>
                  {c.ok ? "✓" : "✕"}
                </span>
                <span>
                  <strong>{c.title}</strong>{" "}
                  <span style={{ color: "var(--text-secondary)" }}>
                    ({c.id}) — {c.detail}
                  </span>
                </span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </div>
  );
}
