"use client";

import { cloneElement, isValidElement, type ReactElement, type ReactNode } from "react";

/**
 * Presentational primitives. Every interactive element is at least
 * var(--target) tall, which the active density sets, so target size follows
 * the plan rather than each component deciding for itself.
 */

export function cx(...parts: (string | false | null | undefined)[]): string {
  return parts.filter(Boolean).join(" ");
}

/** A titled surface. `as` keeps the heading level correct for the document outline. */
export function Panel({
  title,
  subtitle,
  actions,
  children,
  headingLevel = 2,
  morphKey,
}: {
  title: string;
  subtitle?: string;
  actions?: ReactNode;
  children: ReactNode;
  headingLevel?: 2 | 3 | 4;
  morphKey?: string;
}) {
  const Heading = `h${headingLevel}` as "h2" | "h3" | "h4";
  // role="group", not a <section> landmark: a panel groups related controls but
  // is not a place to navigate to. Landmarks stay few and meaningful, and two
  // panels can never collide by sharing a name.
  return (
    <div
      role="group"
      className="mdk-panel flex min-w-0 flex-col rounded-[calc(var(--radius)+4px)] border bg-[var(--surface-1)]"
      style={{ borderColor: "var(--border)", gap: "var(--gap)", padding: "var(--pad)" }}
      data-morph-key={morphKey}
      aria-labelledby={morphKey ? `${morphKey}-title` : undefined}
    >
      <div className="flex flex-wrap items-baseline justify-between" style={{ gap: "var(--gap)" }}>
        <div className="min-w-0">
          <Heading
            id={morphKey ? `${morphKey}-title` : undefined}
            className="truncate font-semibold tracking-tight"
            style={{ fontSize: "var(--fs)" }}
          >
            {title}
          </Heading>
          {subtitle ? (
            <p style={{ fontSize: "var(--fs-small)", color: "var(--text-secondary)" }}>{subtitle}</p>
          ) : null}
        </div>
        {actions ? <div className="flex flex-wrap items-center gap-2">{actions}</div> : null}
      </div>
      {children}
    </div>
  );
}

export function Button({
  children,
  onClick,
  variant = "secondary",
  type = "button",
  disabled,
  ariaLabel,
  ariaPressed,
  ariaCurrent,
  ariaExpanded,
  ariaControls,
  fullWidth,
}: {
  children: ReactNode;
  onClick?: () => void;
  /** ghost: borderless toolbar action. good / bad: a status pill that is also a button. */
  variant?: "primary" | "secondary" | "quiet" | "danger" | "ghost" | "good" | "bad";
  type?: "button" | "submit";
  disabled?: boolean;
  ariaLabel?: string;
  ariaPressed?: boolean;
  /** Marks the one item of a set that is current, e.g. the row shown in the detail panel. */
  ariaCurrent?: boolean;
  ariaExpanded?: boolean;
  ariaControls?: string;
  fullWidth?: boolean;
}) {
  const styles: Record<string, string> = {
    primary: "bg-[var(--accent-solid)] text-[var(--accent-on)] border-transparent",
    secondary: "bg-[var(--surface-1)] text-[var(--text-primary)]",
    quiet: "bg-transparent text-[var(--text-primary)]",
    danger: "bg-[var(--surface-1)] text-[var(--status-critical-ink)]",
    ghost: "bg-transparent text-[var(--text-primary)]",
    good: "bg-[var(--status-good-tint)] text-[var(--status-good-ink)] rounded-full",
    bad: "bg-[var(--status-critical-tint)] text-[var(--status-critical-ink)] rounded-full",
  };
  // Borderless variants keep a transparent border so the box does not shift
  // and forced-colors mode can still draw one (see globals.css).
  const borderColor =
    variant === "primary" || variant === "ghost"
      ? "transparent"
      : variant === "good"
        ? "color-mix(in srgb, var(--status-good) 45%, transparent)"
        : variant === "bad"
          ? "color-mix(in srgb, var(--status-critical) 45%, transparent)"
          : "var(--border)";
  return (
    <button
      type={type}
      onClick={onClick}
      disabled={disabled}
      aria-label={ariaLabel}
      aria-pressed={ariaPressed}
      aria-current={ariaCurrent ? "true" : undefined}
      aria-expanded={ariaExpanded}
      aria-controls={ariaControls}
      className={cx(
        "mdk-chip mdk-btn relative inline-flex items-center justify-center rounded-[var(--radius)] border font-medium",
        `mdk-btn-${variant}`,
        "disabled:opacity-50",
        styles[variant],
        fullWidth && "w-full",
      )}
      style={{
        minHeight: "var(--target)",
        minWidth: "var(--target)",
        paddingInline: "calc(var(--pad) * 0.9)",
        fontSize: "var(--fs-small)",
        borderColor,
      }}
    >
      {children}
    </button>
  );
}

const STATUS_META = {
  good: { color: "var(--status-good)", ink: "var(--status-good-ink)", tint: "var(--status-good-tint)", icon: "✓" },
  warning: { color: "var(--status-warning)", ink: "var(--status-warning-ink)", tint: "var(--status-warning-tint)", icon: "!" },
  serious: { color: "var(--status-serious)", ink: "var(--text-primary)", tint: "var(--status-warning-tint)", icon: "!" },
  critical: { color: "var(--status-critical)", ink: "var(--status-critical-ink)", tint: "var(--status-critical-tint)", icon: "✕" },
  neutral: { color: "var(--axis)", ink: "var(--text-secondary)", tint: "var(--surface-3)", icon: "•" },
} as const;

export type StatusTone = keyof typeof STATUS_META;

/** Status is always an icon plus a text label, so colour never carries meaning alone. */
export function StatusBadge({ tone, label }: { tone: StatusTone; label: string }) {
  const meta = STATUS_META[tone];
  return (
    <span
      className="mdk-chip inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 font-medium"
      style={{ fontSize: "var(--fs-small)", borderColor: "transparent", color: meta.ink, background: meta.tint }}
    >
      <span aria-hidden="true" style={{ color: tone === "warning" || tone === "critical" || tone === "good" ? meta.ink : meta.color }}>
        {meta.icon}
      </span>
      {label}
    </span>
  );
}

export function StatTile({
  label,
  value,
  note,
  tone,
}: {
  label: string;
  value: string;
  note?: string;
  tone?: StatusTone;
}) {
  return (
    // Label, value and note are separate paragraphs, not sibling spans: NVDA
    // read sibling spans as one run ("Transactions5001 pending").
    <div
      className="mdk-cell mdk-inset relative flex min-w-0 flex-col items-start overflow-hidden rounded-[var(--radius)] border"
      style={{ padding: "var(--pad)", gap: "calc(var(--gap) / 3)", borderColor: "transparent" }}
    >
      {/* A tone-coloured top edge; decorative, the badge below carries the meaning. */}
      {tone ? (
        <span aria-hidden="true" className="absolute inset-x-0 top-0 h-[3px]" style={{ background: STATUS_META[tone].color }} />
      ) : null}
      <p className="font-medium" style={{ fontSize: "var(--fs-small)", color: "var(--text-secondary)" }}>{label}</p>
      <p className="font-semibold tabular-nums" style={{ fontFamily: "var(--font-display)", fontSize: "calc(var(--fs) * 1.95)", letterSpacing: "-0.02em", lineHeight: 1.15 }}>
        {value}
      </p>
      {note ? (
        tone ? (
          <p>
            <StatusBadge tone={tone} label={note} />
          </p>
        ) : (
          <p style={{ fontSize: "var(--fs-small)", color: "var(--text-secondary)" }}>{note}</p>
        )
      ) : null}
    </div>
  );
}

export interface Column<T> {
  key: string;
  header: string;
  /** Right-aligns and applies tabular figures. */
  numeric?: boolean;
  render: (row: T) => ReactNode;
}

/**
 * Table with a real caption and scope'd headers. When `onSelect` is given each
 * row gets one button-like cell rather than a click handler on the <tr>, so
 * the row is reachable by keyboard and announced as an action.
 */
export function DataTable<T>({
  caption,
  columns,
  rows,
  rowKey,
  onSelect,
  selectedKey,
  selectLabel = "Open",
  empty = "Nothing to show.",
}: {
  caption: string;
  columns: Column<T>[];
  rows: T[];
  rowKey: (row: T) => string;
  onSelect?: (row: T) => void;
  selectedKey?: string | null;
  selectLabel?: string;
  empty?: string;
}) {
  if (rows.length === 0) {
    return (
      <p style={{ fontSize: "var(--fs-small)", color: "var(--text-secondary)" }}>{empty}</p>
    );
  }
  return (
    // A horizontally scrollable region is focusable so it can be scrolled by
    // keyboard; naming it means that stop is announced rather than silent.
    // `relative` makes it the containing block for the visually-hidden
    // (position: absolute) text inside the table; without it that text
    // escaped the scroller and gave the whole page a horizontal scrollbar at
    // 320 px, failing WCAG 1.4.10 Reflow. Found by the benchmark.
    // On a narrow panel (a phone) the rows stack as label/value cards instead of
    // scrolling sideways (CSS container query in globals.css). The explicit
    // table roles keep the table, its headers and cells announced as a table
    // even when CSS changes their display, which otherwise drops them in some
    // browsers.
    <div className="mdk-table-wrap relative min-w-0 overflow-x-auto" tabIndex={0} role="group" aria-label={caption}>
      <table role="table" className="mdk-table w-full border-collapse" style={{ fontSize: "var(--fs-small)" }}>
        <caption className="mdk-visually-hidden">{caption}</caption>
        <thead role="rowgroup">
          <tr role="row">
            {columns.map((c) => (
              <th
                key={c.key}
                role="columnheader"
                scope="col"
                className={cx("border-b font-medium", c.numeric && "text-right")}
                style={{
                  borderColor: "var(--border)",
                  color: "var(--text-secondary)",
                  padding: "calc(var(--pad) / 2)",
                  textAlign: c.numeric ? "right" : "left",
                }}
              >
                {c.header}
              </th>
            ))}
            {onSelect ? (
              <th role="columnheader" scope="col" className="border-b" style={{ borderColor: "var(--border)" }}>
                <span className="mdk-visually-hidden">Actions</span>
              </th>
            ) : null}
          </tr>
        </thead>
        <tbody role="rowgroup">
          {rows.map((row) => {
            const key = rowKey(row);
            const selected = selectedKey === key;
            return (
              <tr
                key={key}
                role="row"
                data-selected={selected || undefined}
              >
                {columns.map((c) => (
                  <td
                    key={c.key}
                    role="cell"
                    className={cx("mdk-cell border-b align-middle", c.numeric && "tabular-nums")}
                    style={{
                      borderColor: "var(--border)",
                      padding: "calc(var(--pad) / 2)",
                      textAlign: c.numeric ? "right" : "left",
                    }}
                  >
                    {/* Shown only when rows stack on a narrow panel; the header already names the cell for screen readers. */}
                    <span aria-hidden="true" className="mdk-cell-label">
                      {c.header}
                    </span>
                    {c.render(row)}
                  </td>
                ))}
                {onSelect ? (
                  <td role="cell" className="mdk-cell-action border-b" style={{ borderColor: "var(--border)", padding: "calc(var(--pad) / 2)" }}>
                    {/* Named "Investigate tx_…" explicitly: a visually hidden id
                        after the visible word lost its leading space in layout,
                        and NVDA read "Investigatetx_02158". The visible word
                        still starts the name (WCAG 2.5.3). A plain button, not a
                        toggle: it opens the row, and only the open row says so
                        (aria-current), instead of every row saying "not pressed". */}
                    <Button variant="quiet" onClick={() => onSelect(row)} ariaLabel={`${selectLabel} ${key}`} ariaCurrent={selected}>
                      {selected ? <span aria-hidden="true">✓&nbsp;</span> : null}
                      {selectLabel}
                    </Button>
                  </td>
                ) : null}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

export function Field({
  label,
  children,
  hint,
  id,
}: {
  label: string;
  children: ReactNode;
  hint?: string;
  id: string;
}) {
  return (
    <div className="flex min-w-0 flex-col" style={{ gap: "calc(var(--gap) / 3)" }}>
      {/* The control carries the name; the visible label is hidden from the
          tree so NVDA does not read it twice ("Gateway Gateway combo box").
          Chrome does not name a control from an aria-hidden <label>, so the
          control points at it with aria-labelledby, which may reference
          hidden text. htmlFor still focuses the control on click. */}
      <label id={`${id}-label`} htmlFor={id} aria-hidden="true" className="font-medium" style={{ fontSize: "var(--fs-small)" }}>
        {label}
      </label>
      {isValidElement(children)
        ? cloneElement(children as ReactElement<{ "aria-labelledby"?: string }>, { "aria-labelledby": `${id}-label` })
        : children}
      {hint ? (
        <span id={`${id}-hint`} style={{ fontSize: "var(--fs-small)", color: "var(--text-secondary)" }}>
          {hint}
        </span>
      ) : null}
    </div>
  );
}

export const controlStyle = {
  minHeight: "var(--target)",
  padding: "calc(var(--pad) / 2)",
  fontSize: "var(--fs-small)",
  // Form fields keep a visible edge (3:1, WCAG 1.4.11); cards do not need one.
  borderColor: "var(--control-border)",
  background: "var(--surface-1)",
  color: "var(--text-primary)",
};

export function EmptyState({
  title,
  hint,
  action,
}: {
  title: string;
  hint?: string;
  /** A way out of the empty state, so a step is never a dead end. */
  action?: { label: string; onClick: () => void };
}) {
  return (
    <div
      className="flex flex-col items-start justify-center rounded-[var(--radius)] border border-dashed"
      style={{ padding: "var(--pad)", gap: "calc(var(--gap) / 2)", borderColor: "var(--border)" }}
    >
      <p className="font-medium" style={{ fontSize: "var(--fs-small)" }}>
        {title}
      </p>
      {action ? (
        <Button variant="primary" onClick={action.onClick}>
          {action.label}
        </Button>
      ) : null}
      {hint ? (
        <p style={{ fontSize: "var(--fs-small)", color: "var(--text-secondary)" }}>{hint}</p>
      ) : null}
    </div>
  );
}
