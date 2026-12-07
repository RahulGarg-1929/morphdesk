"use client";

import { useEffect, useRef } from "react";
import type { Proposal } from "@/lib/morph/store";
import { Button } from "@/ui/primitives";

/**
 * The consent step for changes nobody asked for (ARCHITECTURE §8).
 *
 * Non-modal and with no timeout: it never blocks the page and never decides
 * on the viewer's behalf by waiting. It is announced through the shell's live
 * region, so it does not need to be a live region itself.
 */
export function ProposalBanner({
  proposal,
  onAccept,
  onDecline,
  onUndo,
  onClose,
}: {
  proposal: Proposal;
  onAccept: () => void;
  onDecline: () => void;
  onUndo: () => void;
  onClose: () => void;
}) {
  const heading = useRef<HTMLHeadingElement>(null);
  const applied = proposal.status === "applied";

  // After "Switch layout" the button the viewer pressed is gone. Put focus on
  // the confirmation, so the next Tab reaches Undo instead of falling to the
  // top of the page.
  useEffect(() => {
    if (applied) heading.current?.focus();
  }, [applied]);

  return (
    <div
      role="group"
      aria-labelledby="proposal-heading"
      data-proposal={proposal.status}
      className="mdk-panel rounded-[calc(var(--radius)+4px)] border"
      style={{
        borderColor: "var(--accent-solid)",
        borderLeftWidth: 4,
        background: "linear-gradient(90deg, var(--accent-tint), var(--surface-1) 45%)",
        padding: "calc(var(--pad) / 1.2)",
      }}
    >
      <h2
        id="proposal-heading"
        ref={heading}
        tabIndex={-1}
        className="font-semibold"
        style={{ fontSize: "var(--fs)" }}
      >
        {applied ? "Layout switched" : proposal.cause === "behavior" ? "Suggested simpler layout" : "Suggested change for this device"}
      </h2>
      <p style={{ fontSize: "var(--fs-small)" }}>
        {applied ? "Now showing" : "Suggested layout"}: {proposal.shape}.
      </p>
      {proposal.chosenBefore && !applied ? (
        <p style={{ fontSize: "var(--fs-small)" }}>You switched to this for this task before. It still waits for you to choose.</p>
      ) : null}
      <ul className="mt-1 list-disc pl-5" style={{ fontSize: "var(--fs-small)", color: "var(--text-secondary)" }}>
        {proposal.reasons.slice(0, 4).map((r) => (
          <li key={r.code + r.message}>{r.message}</li>
        ))}
      </ul>
      <div className="mt-2 flex flex-wrap items-center" style={{ gap: "calc(var(--gap) / 2)" }}>
        {applied ? (
          <>
            <Button onClick={onUndo}>Undo</Button>
            <Button variant="quiet" onClick={onClose}>
              Close
            </Button>
          </>
        ) : (
          <>
            <Button variant="primary" onClick={onAccept}>
              Switch layout
            </Button>
            <Button onClick={onDecline}>Not now</Button>
            <span style={{ fontSize: "var(--fs-small)", color: "var(--text-secondary)" }}>
              Nothing changes unless you choose.
            </span>
          </>
        )}
      </div>
    </div>
  );
}
