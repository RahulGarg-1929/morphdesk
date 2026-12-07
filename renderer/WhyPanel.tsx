"use client";

import type { LayoutPlan, Reason } from "@/lib/schema";
import { DRAWER_PLACE, GLOBAL_PLACE, diffPlans, isEmptyDiff, placements } from "@/lib/diff/tree";
import { Button } from "@/ui/primitives";

const NEED_SUBJECTS = new Set(["motor", "vision", "cognitive", "situational"]);

/**
 * "Why does it look like this?" Every sentence here comes from the planner's
 * own Reason list or from diffing two plans; nothing is hand-written per case,
 * so the panel cannot explain a decision the planner did not make.
 */
export function WhyPanel({
  plan,
  previous,
  titleOf,
}: {
  plan: LayoutPlan;
  previous: LayoutPlan | null;
  titleOf: (id: string) => string;
}) {
  const diff = previous ? diffPlans(previous, plan) : null;
  const where = placements(plan);
  const firstReason = new Map<string, Reason>();
  // The most specific reason per component: a later decision (e.g. "asked
  // for", "moved earlier") explains the final state better than an earlier one.
  for (const r of plan.reasons) firstReason.set(r.subject, r);
  const needs = plan.reasons.filter((r) => NEED_SUBJECTS.has(r.subject));
  const layout = plan.reasons.filter((r) => !NEED_SUBJECTS.has(r.subject) && !where.has(r.subject));

  const added = new Set(diff?.added.map((x) => x.id));
  const movedFrom = new Map(diff?.moved.map((x) => [x.id, x.from]));
  const demoted = new Set(diff?.demoted.map((x) => x.id));

  const download = () => {
    const blob = new Blob([JSON.stringify(plan, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `morphdesk-plan-${plan.id}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const groups: { title: string; ids: string[] }[] = [
    ...plan.stages.map((s) => ({ title: s.title, ids: [...s.components, ...(s.context ?? [])].map((c) => c.id) })),
    { title: GLOBAL_PLACE, ids: plan.globals.map((g) => g.id) },
    { title: `${DRAWER_PLACE} (not on screen, still reachable)`, ids: plan.drawer },
  ].filter((g) => g.ids.length > 0);

  return (
    <div
      id="why-panel"
      role="group"
      aria-labelledby="why-heading"
      className="mdk-panel rounded-[calc(var(--radius)+4px)] border"
      style={{ borderColor: "var(--border)", background: "var(--surface-1)", padding: "var(--pad)" }}
    >
      <div className="flex flex-wrap items-baseline justify-between" style={{ gap: "var(--gap)" }}>
        <h2 id="why-heading" className="font-semibold" style={{ fontSize: "var(--fs)" }}>
          Why this layout?
        </h2>
        <Button variant="quiet" onClick={download}>
          Download plan JSON
        </Button>
      </div>
      <p style={{ fontSize: "var(--fs-small)", color: "var(--text-secondary)" }}>
        {/* One string: split JSX text becomes separate runs, which the screen-reader regression test cannot tell from a glued word. */}
        {`Plan ${plan.id}: ${plan.archetype.replace("-", " ")}, ${plan.stages.length} step${plan.stages.length === 1 ? "" : "s"}, ${plan.density} spacing, ${plan.a11y.minTargetPx}px minimum targets. Every line below comes from the planner itself.`}
      </p>

      <h3 className="mt-3 font-semibold" style={{ fontSize: "var(--fs-small)" }}>
        What changed
      </h3>
      {!diff ? (
        <p style={{ fontSize: "var(--fs-small)", color: "var(--text-secondary)" }}>This is the first layout of the session.</p>
      ) : isEmptyDiff(diff) ? (
        <p style={{ fontSize: "var(--fs-small)", color: "var(--text-secondary)" }}>Same arrangement as before; only settings changed.</p>
      ) : (
        <>
          <ul className="mt-1 flex flex-col" style={{ fontSize: "var(--fs-small)", gap: 6 }}>
            {diff.archetype ? <Change label="Layout" from={diff.archetype[0].replace("-", " ")} to={diff.archetype[1].replace("-", " ")} /> : null}
            {diff.steps ? <Change label="Steps" from={String(diff.steps[0])} to={String(diff.steps[1])} /> : null}
            {diff.nav ? <Change label="Navigation" from={diff.nav[0].replace("-", " ")} to={diff.nav[1].replace("-", " ")} /> : null}
            {diff.density ? <Change label="Spacing" from={diff.density[0]} to={diff.density[1]} /> : null}
          </ul>
          <p className="mt-2" style={{ fontSize: "var(--fs-small)", color: "var(--text-secondary)" }}>
            {`${diff.added.length} added, ${diff.moved.length} moved to another step, ${diff.demoted.length} moved to the drawer, ${diff.kept} unchanged.`}
          </p>
        </>
      )}

      <h3 className="mt-3 font-semibold" style={{ fontSize: "var(--fs-small)" }}>
        The layout, step by step
      </h3>
      <ol className="flex flex-col" style={{ gap: "calc(var(--gap) / 2)", fontSize: "var(--fs-small)" }}>
        {groups.map((g) => (
          <li key={g.title}>
            <span className="font-medium">{g.title}</span>
            <ul className="pl-5" style={{ listStyle: "circle" }}>
              {g.ids.map((id) => {
                const marker = added.has(id)
                  ? "new here"
                  : movedFrom.has(id)
                    ? `moved from ${movedFrom.get(id)}`
                    : demoted.has(id)
                      ? "just moved to the drawer"
                      : null;
                return (
                  <li key={id}>
                    {titleOf(id)}
                    {/* A real space, not only a margin: without it NVDA read
                        "Failed transactionsmoved from Overview". */}
                    {marker ? " " : null}
                    {marker ? (
                      <span
                        className="ml-1 rounded-full px-2 font-medium"
                        style={
                          added.has(id)
                            ? { background: "var(--status-good-tint)", color: "var(--status-good-ink)" }
                            : demoted.has(id)
                              ? { background: "var(--status-warning-tint)", color: "var(--status-warning-ink)" }
                              : { background: "var(--accent-tint)", color: "var(--accent-ink)" }
                        }
                      >
                        {marker}
                      </span>
                    ) : null}
                    {firstReason.get(id) ? (
                      <span style={{ color: "var(--text-secondary)" }}> — {firstReason.get(id)!.message}</span>
                    ) : null}
                  </li>
                );
              })}
            </ul>
          </li>
        ))}
      </ol>

      <h3 className="mt-3 font-semibold" style={{ fontSize: "var(--fs-small)" }}>
        What the page noticed
      </h3>
      {needs.length === 0 ? (
        <p style={{ fontSize: "var(--fs-small)", color: "var(--text-secondary)" }}>
          Nothing that needs adapting. Detected locally, never sent anywhere.
        </p>
      ) : (
        <ul className="list-disc pl-5" style={{ fontSize: "var(--fs-small)" }}>
          {needs.map((r) => (
            <li key={r.code}>
              {r.message}
              {r.evidence ? <span style={{ color: "var(--text-secondary)" }}> (evidence: {r.evidence})</span> : null}
            </li>
          ))}
        </ul>
      )}

      <h3 className="mt-3 font-semibold" style={{ fontSize: "var(--fs-small)" }}>
        Layout decisions
      </h3>
      <ul className="list-disc pl-5" style={{ fontSize: "var(--fs-small)" }}>
        {layout.map((r, i) => (
          <li key={`${r.code}-${i}`}>
            {r.message}
            {r.evidence ? <span style={{ color: "var(--text-secondary)" }}> ({r.evidence})</span> : null}
          </li>
        ))}
      </ul>

      <details className="mt-3" style={{ fontSize: "var(--fs-small)" }}>
        <summary className="mdk-summary cursor-pointer font-medium" style={{ minHeight: "var(--target)", display: "flex", alignItems: "center" }}>
          Show the plan as JSON
        </summary>
        <pre
          tabIndex={0}
          aria-label={`Plan ${plan.id} as JSON`}
          className="mt-2 max-h-80 overflow-auto rounded-[var(--radius)] border"
          style={{ borderColor: "var(--border)", padding: "calc(var(--pad) / 2)", fontSize: "12px" }}
        >
          {JSON.stringify(plan, null, 2)}
        </pre>
      </details>
    </div>
  );
}

/**
 * One before → after row. Real spaces between the parts (not only margins), so
 * a screen reader reads "Layout: dashboard → split detail" rather than one
 * glued word.
 */
function Change({ label, from, to }: { label: string; from: string; to: string }) {
  return (
    // Inline, not flex: a flex row drops whitespace-only text between items.
    <li style={{ lineHeight: 1.9 }}>
      <span className="inline-block font-medium" style={{ minWidth: "6.5rem" }}>{`${label}:`}</span>{" "}
      <span className="rounded-full px-2 line-through" style={{ background: "var(--surface-3)", color: "var(--text-secondary)" }}>
        {from}
      </span>
      {/* The arrow is plain inline text with its spaces, as it was before the
          chips: a separate hidden "to" span was trimmed by the browser and read
          as "dashboardtosplit detail" (caught by the screen-reader test). */}
      {" → "}
      <span className="rounded-full px-2 font-medium" style={{ background: "var(--accent-tint)", color: "var(--accent-ink)" }}>
        {to}
      </span>
    </li>
  );
}
