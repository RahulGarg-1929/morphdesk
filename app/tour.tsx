"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { Button } from "@/ui/primitives";
import type { TourDeviceStep } from "@/lib/morph/tourDevice";

/**
 * The 60-second path for someone seeing MorphDesk for the first time (a judge,
 * usually). Each step does the thing rather than describing where to click,
 * and says what to look for.
 */
export function Tour({
  device,
  onInvestigate,
  onPhone,
  onWhy,
  onStartOver,
  onClose,
}: {
  /** Which device to simulate in step 2; see lib/morph/tourDevice.ts. */
  device: TourDeviceStep;
  onInvestigate: () => void;
  onPhone: () => void;
  onWhy: () => void;
  onStartOver: () => void;
  onClose: () => void;
}) {
  return (
    <div
      id="tour-panel"
      role="group"
      aria-labelledby="tour-heading"
      className="mdk-panel rounded-[calc(var(--radius)+4px)] border"
      style={{ borderColor: "var(--border)", background: "var(--surface-1)", padding: "calc(var(--pad) / 1.2)" }}
    >
      <div className="flex flex-wrap items-baseline justify-between" style={{ gap: "var(--gap)" }}>
        <h2 id="tour-heading" className="font-semibold" style={{ fontSize: "var(--fs)" }}>
          60-second tour
        </h2>
        <div className="flex flex-wrap" style={{ gap: "calc(var(--gap) / 2)" }}>
          <Button variant="quiet" onClick={onStartOver}>
            Start over
          </Button>
          <Button variant="quiet" onClick={onClose}>
            Close tour
          </Button>
        </div>
      </div>
      <ol className="mt-2 flex flex-col" style={{ gap: "calc(var(--gap) / 1.5)", fontSize: "var(--fs-small)" }}>
        <Step n={1} action={<Button onClick={onInvestigate}>Ask: investigate failures</Button>}>
          The dashboard is rebuilt as a four-step investigation: failed transactions, root cause, related events, resolution. The badge
          shows the new layout passed its safety checks before it was drawn.
        </Step>
        <Step n={2} action={<Button onClick={onPhone}>{device.label}</Button>}>
          {device.kind === "wide" ? (
            <>
              You are on a phone, so the page already opened in its phone layout. This simulates a wide screen instead, with your
              touch targets kept large.{" "}
            </>
          ) : null}
          Nothing moves under you. A suggestion appears just below with the planner&apos;s reasons; choose <strong>Switch layout</strong>{" "}
          to accept it. The <strong>Simulating device</strong> button at the top shows and resets what is simulated.
        </Step>
        <Step n={3} action={<Button onClick={onWhy}>Show why</Button>}>
          What changed and why, panel by panel. Open <strong>Why not?</strong> at the bottom to see why each hidden panel is hidden, and
          bring one back.
        </Step>
        <Step n={4}>
          Press <strong>Undo</strong> at the top: the exact previous layout returns.
        </Step>
        <Step
          n={5}
          action={
            <Link
              href="/bench"
              className="mdk-chip inline-flex items-center justify-center rounded-[var(--radius)] border font-medium"
              style={{ minHeight: "var(--target)", paddingInline: "calc(var(--pad) * 0.9)", borderColor: "var(--border)" }}
            >
              Open the benchmark
            </Link>
          }
        >
          Scripted measurements against a fixed dashboard, including where the dashboard wins.
        </Step>
      </ol>
    </div>
  );
}

function Step({ n, action, children }: { n: number; action?: ReactNode; children: ReactNode }) {
  return (
    <li className="flex flex-wrap items-center" style={{ gap: "calc(var(--gap) / 2) var(--gap)" }}>
      <span aria-hidden="true" className="font-semibold tabular-nums" style={{ minWidth: "1.5em" }}>
        {n}.
      </span>
      {action ? <span className="shrink-0">{action}</span> : null}
      <span className="min-w-0 flex-1" style={{ minWidth: "min(14rem, 100%)", color: "var(--text-secondary)" }}>
        {children}
      </span>
    </li>
  );
}
