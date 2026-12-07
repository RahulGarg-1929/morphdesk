import Link from "next/link";
import data from "@/bench/results.json";

export const metadata = { title: "Benchmark · MorphDesk" };

type Run = (typeof data.results)[number];

/** One row of the comparison. `better` says which direction wins. */
const METRICS: {
  label: string;
  hint: string;
  mode: "keyboard" | "pointer";
  value: (r: Run) => number | null;
  unit?: string;
  better: "lower" | "higher";
}[] = [
  {
    label: "Keyboard focus moves to finish",
    hint: "Tab or Shift+Tab presses, whichever is shorter for each step, from page load until Retry is pressed.",
    mode: "keyboard",
    value: (r) => r.tabs,
    better: "lower",
  },
  {
    label: "Clicks or taps to finish",
    hint: "Every activation, including stating the task in MorphDesk and moving between its steps.",
    mode: "pointer",
    value: (r) => r.activations,
    better: "lower",
  },
  {
    label: "Interactive elements on the page when acting",
    hint: "Everything focusable and visible at the moment Retry is pressed: how much there is to scan.",
    mode: "pointer",
    value: (r) => r.interactive,
    better: "lower",
  },
  {
    label: "Screen reader: text items before Retry",
    hint:
      "Read from Chrome's accessibility tree (what NVDA and JAWS are given) when acting, from the top of the page: each piece of text in its own element counts once. A screen reader may group some, such as a table row, so real arrow-key counts differ.",
    mode: "pointer",
    value: (r) => r.readingStops,
    better: "lower",
  },
  {
    label: "Screen reader: headings before Retry",
    hint: "Headings above the Retry button when acting: presses of H for a user who skims by heading, from the top of the page.",
    mode: "pointer",
    value: (r) => r.headingsBefore,
    better: "lower",
  },
  {
    label: "Smallest interactive target",
    hint: "Smallest width or height of any visible interactive element when acting. WCAG 2.2 SC 2.5.8 asks for 24 px.",
    mode: "pointer",
    value: (r) => r.smallestTargetPx,
    unit: "px",
    better: "higher",
  },
  {
    label: "How far down the page the action is",
    hint: "Top of the Retry button, measured from the top of the page: a proxy for scrolling.",
    mode: "pointer",
    value: (r) => r.actionTopPx,
    unit: "px",
    better: "lower",
  },
  {
    label: "Horizontal scroll, worst point on the path",
    hint: "Page-level horizontal scrolling at any step. WCAG 1.4.10 Reflow asks for none at 320 CSS px.",
    mode: "pointer",
    value: (r) => r.horizontalOverflowPx,
    unit: "px",
    better: "lower",
  },
  {
    label: "Automated accessibility violations when acting",
    hint: "axe-core, WCAG 2.0–2.2 A/AA rules, serious or worse. Automated checks find only part of real problems.",
    mode: "pointer",
    value: (r) => r.axeViolations,
    better: "lower",
  },
];

function find(profile: string, variant: string, mode: string) {
  return data.results.find((r) => r.profile === profile && r.variant === variant && r.mode === mode);
}

function verdict(b: number | null | undefined, m: number | null | undefined, better: "lower" | "higher") {
  if (b == null || m == null) return "—";
  if (b === m) return "Same";
  const morphWins = better === "lower" ? m < b : m > b;
  return morphWins ? "MorphDesk" : "Baseline";
}

export default function BenchPage() {
  const when = new Date(data.generatedAt);
  return (
    <div data-density="comfortable" className="min-h-full" style={{ background: "var(--surface-0, transparent)" }}>
      <a href="#bench-main" className="mdk-skip-link">
        Skip to results
      </a>
      <header className="border-b" style={{ background: "var(--surface-1)", borderColor: "var(--border)", padding: "var(--pad)" }}>
        <div className="mx-auto max-w-5xl">
          <h1 className="font-semibold tracking-tight" style={{ fontSize: "calc(var(--fs) * 1.35)" }}>
            Benchmark: fixed dashboard vs MorphDesk
          </h1>
          <p style={{ fontSize: "var(--fs-small)", color: "var(--text-secondary)" }}>
            Task: {data.task.toLowerCase()}. <Link href="/" className="underline">Open MorphDesk</Link> ·{" "}
            <Link href="/baseline" className="underline">Open the baseline</Link>
          </p>
        </div>
      </header>

      <main id="bench-main" tabIndex={-1} className="mx-auto flex max-w-5xl flex-col" style={{ padding: "var(--pad)", gap: "calc(var(--gap) * 1.5)" }}>
        <section
          aria-labelledby="honest-heading"
          className="rounded-[var(--radius)] border"
          style={{ borderColor: "var(--border)", borderLeftWidth: 4, borderLeftColor: "var(--accent-solid)", padding: "var(--pad)", background: "var(--surface-1)" }}
        >
          <h2 id="honest-heading" className="font-semibold" style={{ fontSize: "var(--fs)" }}>
            What these numbers are, and are not
          </h2>
          <ul className="mt-1 list-disc pl-5" style={{ fontSize: "var(--fs-small)" }}>
            <li>
              <strong>Simulated proxy metrics</strong> from a scripted Chromium session (Playwright). <strong>Not a user study.</strong> They count how
              much interface stands between a person and one action; they do not show that real people are faster or more satisfied.
            </li>
            <li>
              The baseline is built from the <strong>same components, data and styles</strong>, with every panel on one responsive page. It is a
              conventional dashboard, not a broken one: everything the task needs is on it.
            </li>
            <li>
              MorphDesk is charged for every step, including stating the task (one scenario button) and moving between its steps. Where the
              baseline wins, the table says so.
            </li>
            <li>Reproduce with <code>npm run bench</code>. The script is <code>bench/run.mjs</code>.</li>
          </ul>
        </section>

        {data.profiles.map((profile) => (
          <section key={profile.id} aria-labelledby={`p-${profile.id}`} className="flex flex-col" style={{ gap: "calc(var(--gap) / 2)" }}>
            <h2 id={`p-${profile.id}`} className="font-semibold" style={{ fontSize: "var(--fs)" }}>
              {profile.label}
            </h2>
            <div className="relative overflow-x-auto" tabIndex={0} role="group" aria-label={`Results: ${profile.label}`}>
              <table className="w-full border-collapse" style={{ fontSize: "var(--fs-small)" }}>
                <caption className="mdk-visually-hidden">Baseline and MorphDesk compared, {profile.label}</caption>
                <thead>
                  <tr>
                    {["Measure", "Baseline", "MorphDesk", "Better"].map((h) => (
                      <th key={h} scope="col" className="border-b text-left font-semibold" style={{ borderColor: "var(--border)", padding: "8px" }}>
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {METRICS.map((m) => {
                    const b = find(profile.id, "baseline", m.mode);
                    const d = find(profile.id, "morphdesk", m.mode);
                    const bv = b ? m.value(b) : null;
                    const dv = d ? m.value(d) : null;
                    const v = verdict(bv, dv, m.better);
                    return (
                      <tr key={m.label}>
                        <th scope="row" className="border-b text-left align-top font-normal" style={{ borderColor: "var(--border)", padding: "8px" }}>
                          {/* Paragraphs, not spans: as spans the label and hint read as one run. */}
                          <p className="font-medium">{m.label}</p>
                          <p style={{ color: "var(--text-secondary)" }}>
                            {m.hint} ({m.better} is better)
                          </p>
                        </th>
                        <td className="border-b align-top tabular-nums" style={{ borderColor: "var(--border)", padding: "8px" }}>
                          {bv ?? "—"}
                          {bv != null && m.unit ? ` ${m.unit}` : ""}
                        </td>
                        <td className="border-b align-top tabular-nums" style={{ borderColor: "var(--border)", padding: "8px" }}>
                          {dv ?? "—"}
                          {dv != null && m.unit ? ` ${m.unit}` : ""}
                        </td>
                        <td className="border-b align-top font-medium" style={{ borderColor: "var(--border)", padding: "8px" }}>
                          {v}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <details style={{ fontSize: "var(--fs-small)" }}>
              <summary className="mdk-summary cursor-pointer" style={{ minHeight: 32, display: "flex", alignItems: "center" }}>
                Keyboard path, step by step (focus moves in brackets)
              </summary>
              <ul className="mt-1 list-disc pl-5">
                {(["baseline", "morphdesk"] as const).map((v) => (
                  <li key={v}>
                    <strong>{data.variants[v].label}:</strong> {find(profile.id, v, "keyboard")?.trail.join(" → ")}
                  </li>
                ))}
              </ul>
            </details>
          </section>
        ))}

        <section aria-labelledby="reading-heading">
          <h2 id="reading-heading" className="font-semibold" style={{ fontSize: "var(--fs)" }}>
            How to read this
          </h2>
          <p className="mt-1" style={{ fontSize: "var(--fs-small)" }}>
            MorphDesk trades clicks for focus. Splitting the task into steps costs more clicks or taps than one long page; the baseline wins
            that row on every profile. In return each screen has fewer things on it, the action sits nearer the top, keyboard users need
            fewer focus moves, a screen reader meets far less before the action, and targets grow on touch screens. Both pass the automated checks and neither scrolls sideways at 320 px; the
            baseline did too until this benchmark found a bug in a table component they share, which is now fixed for both. Whether the
            trade helps real people is what a user study would have to show; this page does not claim it.
          </p>
        </section>

        <p style={{ fontSize: "var(--fs-small)", color: "var(--text-secondary)" }}>
          Generated {when.toISOString().replace("T", " ").slice(0, 16)} UTC from commit {data.commit}. {data.disclaimer}
        </p>
      </main>
    </div>
  );
}
