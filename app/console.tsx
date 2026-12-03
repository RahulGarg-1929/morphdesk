"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { ContextSnapshot, IntentPlan } from "@/lib/schema";
import { buildPlan } from "@/lib/planner/plan";
import { matchIntent } from "@/lib/intent/matcher";
import { useMorph, undoCheck } from "@/lib/morph/store";
import { useDeviceContext } from "@/lib/signals/context";
import { INTENTS, getIntentDef } from "@/domains/payments-ops/intents";
import { getSpec } from "@/domains/payments-ops/registry";
import { usePayments } from "@/domains/payments-ops/store";
import { Shell } from "@/renderer/Shell";
import { ContractBadge } from "@/renderer/ContractBadge";
import { Button, controlStyle } from "@/ui/primitives";

const SCENARIOS: { id: IntentPlan["intentId"]; text: string }[] = [
  { id: "investigate_failures", text: "Investigate today's failed transactions" },
  { id: "monitor_overview", text: "Show me everything" },
  { id: "reconcile_settlement", text: "Reconcile settlements" },
  { id: "handle_dispute", text: "Respond to a dispute" },
  { id: "triage_alerts", text: "What is on fire?" },
];

export function Console() {
  const device = useDeviceContext();
  const loadData = usePayments((s) => s.load);
  const dataStatus = usePayments((s) => s.status);

  const { plan, contract, activeStage, history, pinned, lastAnnouncement, apply, undo, setStage, setPinned } = useMorph();
  const [text, setText] = useState("");
  const [intent, setIntent] = useState<IntentPlan>(() => matchIntent("Show me everything"));
  const [clarify, setClarify] = useState<IntentPlan["clarify"]>(undefined);
  const [showDrawer, setShowDrawer] = useState(false);
  const lastCause = useRef<"explicit" | "device">("explicit");

  useEffect(() => {
    void loadData();
  }, [loadData]);

  // Replan whenever the intent or the device context changes. A context change
  // is not an explicit request, so a pinned layout ignores it.
  useEffect(() => {
    const candidate = buildPlan({ intent, context: device });
    apply(candidate, lastCause.current);
    lastCause.current = "device";
  }, [intent, device, apply]);

  const submit = (value: string) => {
    const resolved = matchIntent(value);
    lastCause.current = "explicit";
    if (resolved.clarify) {
      setClarify(resolved.clarify);
      return;
    }
    setClarify(undefined);
    setIntent(resolved);
  };

  const chooseIntent = (id: IntentPlan["intentId"], label: string) => {
    lastCause.current = "explicit";
    setClarify(undefined);
    setText(label);
    setIntent({ intentId: id, confidence: 1, slots: {}, source: "scenario" });
  };

  const reasonFor = useMemo(() => {
    const map = new Map<string, string>();
    for (const r of plan?.reasons ?? []) if (!map.has(r.subject)) map.set(r.subject, r.message);
    return map;
  }, [plan]);

  if (!plan || !contract) {
    return (
      <main className="flex flex-1 items-center justify-center" style={{ padding: "var(--pad)" }}>
        <p style={{ color: "var(--text-secondary)" }}>Preparing the console…</p>
      </main>
    );
  }

  const intentDef = getIntentDef(plan.inputs.intent.intentId);

  return (
    <Shell
      plan={plan}
      activeStage={activeStage}
      onStage={setStage}
      announcement={dataStatus === "ready" ? lastAnnouncement : "Loading data…"}
      header={
        <div className="mx-auto flex w-full max-w-7xl flex-col" style={{ gap: "var(--gap)" }}>
          <div className="flex flex-wrap items-baseline justify-between" style={{ gap: "var(--gap)" }}>
            <div className="min-w-0">
              <h1 className="font-semibold tracking-tight" style={{ fontSize: "calc(var(--fs) * 1.25)" }}>
                MorphDesk
              </h1>
              <p style={{ fontSize: "var(--fs-small)", color: "var(--text-secondary)" }}>
                {intentDef.description}
              </p>
            </div>
            <div className="flex flex-wrap items-center" style={{ gap: "calc(var(--gap) / 2)" }}>
              <ContractBadge contract={contract} extra={undoCheck({ history, plan })} />
              <Button onClick={undo} disabled={history.length === 0}>
                Undo
              </Button>
              <Button ariaPressed={pinned} onClick={() => setPinned(!pinned)}>
                {pinned ? "Layout pinned" : "Pin layout"}
              </Button>
            </div>
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              submit(text);
            }}
            className="flex flex-wrap items-end"
            style={{ gap: "calc(var(--gap) / 2)" }}
          >
            <div className="flex min-w-0 flex-1 flex-col" style={{ gap: "calc(var(--gap) / 3)" }}>
              <label htmlFor="intent-input" className="font-medium" style={{ fontSize: "var(--fs-small)" }}>
                What are you trying to do?
              </label>
              <input
                id="intent-input"
                value={text}
                onChange={(e) => setText(e.target.value)}
                placeholder="Investigate today's failed transactions"
                className="w-full rounded-[var(--radius)] border"
                style={controlStyle}
              />
            </div>
            <Button type="submit" variant="primary">
              Rebuild interface
            </Button>
          </form>

          <div className="flex flex-wrap items-center" style={{ gap: "calc(var(--gap) / 2)" }}>
            <span style={{ fontSize: "var(--fs-small)", color: "var(--text-secondary)" }}>Or start from:</span>
            {SCENARIOS.map((s) => (
              <Button
                key={s.id}
                variant={s.id === plan.inputs.intent.intentId ? "primary" : "secondary"}
                ariaPressed={s.id === plan.inputs.intent.intentId}
                onClick={() => chooseIntent(s.id, s.text)}
              >
                {s.text}
              </Button>
            ))}
          </div>

          {clarify ? (
            <div role="status" className="rounded-[var(--radius)] border" style={{ borderColor: "var(--border)", padding: "calc(var(--pad) / 1.5)" }}>
              <p style={{ fontSize: "var(--fs-small)" }}>
                I am not confident what that means, so nothing has changed. Did you mean:
              </p>
              <div className="mt-2 flex flex-wrap" style={{ gap: "calc(var(--gap) / 2)" }}>
                {clarify.map((id) => {
                  const def = INTENTS.find((i) => i.id === id);
                  return def ? (
                    <Button key={id} onClick={() => chooseIntent(id, def.label)}>
                      {def.label}
                    </Button>
                  ) : null;
                })}
              </div>
            </div>
          ) : null}
        </div>
      }
      footer={
        plan.drawer.length > 0 ? (
          <section
            aria-labelledby="drawer-heading"
            className="rounded-[var(--radius)] border"
            style={{ borderColor: "var(--border)", padding: "var(--pad)" }}
          >
            <div className="flex flex-wrap items-center justify-between" style={{ gap: "var(--gap)" }}>
              <h2 id="drawer-heading" className="font-semibold" style={{ fontSize: "var(--fs)" }}>
                Not shown right now ({plan.drawer.length})
              </h2>
              <Button onClick={() => setShowDrawer((v) => !v)} ariaPressed={showDrawer}>
                {showDrawer ? "Hide reasons" : "Why not?"}
              </Button>
            </div>
            {showDrawer ? (
              <ul className="mt-2 flex flex-col" style={{ gap: "calc(var(--gap) / 3)" }}>
                {plan.drawer.map((id) => (
                  <li key={id} style={{ fontSize: "var(--fs-small)" }}>
                    <strong>{getSpec(id)?.title ?? id}</strong>{" "}
                    <span style={{ color: "var(--text-secondary)" }}>
                      — {reasonFor.get(id) ?? "Not part of this task."} Still reachable from search.
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <p style={{ fontSize: "var(--fs-small)", color: "var(--text-secondary)" }}>
                Nothing is deleted. Everything here stays reachable from search.
              </p>
            )}
          </section>
        ) : null
      }
    />
  );
}

export type { ContextSnapshot };
