"use client";

import { useMemo, useState } from "react";
import { Button, DataTable, EmptyState, Panel, StatTile, StatusBadge, type StatusTone } from "@/ui/primitives";
import { ROWS_PER_DENSITY } from "@/ui/density";
import { usePayments } from "../store";
import { computeKpis, dominantFailurePattern, hourlyVolume, type HourBucket } from "../lib/analysis";
import { clockUTC, failureLabel, money, percent, sinceLabel } from "../lib/format";

export type { ComponentProps } from "@/lib/domain";
import type { ComponentProps } from "@/lib/domain";

export function KpiStrip() {
  const data = usePayments((s) => s.data);
  const kpis = useMemo(() => computeKpis(data?.transactions ?? []), [data]);
  if (!data) return null;

  const rateTone: StatusTone = kpis.successRate >= 95 ? "good" : kpis.successRate >= 90 ? "warning" : "critical";
  const volume = data.transactions.filter((t) => t.status === "success").reduce((s, t) => s + t.amount, 0);

  return (
    <Panel
      title="At a glance"
      subtitle={`Most recent ${kpis.total.toLocaleString("en-IN")} transactions`}
      morphKey="kpi-strip"
    >
      {/* Sized by the panel, not the viewport: four tiles when there is room,
          one when there is not. A fixed two columns overflowed a 320 px screen
          at spacious density (found by the benchmark's reflow measurement). */}
      <div
        className="grid"
        style={{ gap: "var(--gap)", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 9.5rem), 1fr))" }}
        data-testid="kpi-grid"
      >
        <StatTile
          label="Authorisation rate"
          value={percent(kpis.successRate)}
          note={rateTone === "good" ? "Within target" : "Below 95% target"}
          tone={rateTone}
        />
        <StatTile label="Transactions" value={kpis.total.toLocaleString("en-IN")} note={`${kpis.pending} pending`} />
        <StatTile
          label="Failures"
          value={kpis.failed.toLocaleString("en-IN")}
          note={kpis.failed > 0 ? "Needs investigation" : "None"}
          tone={kpis.failed > 0 ? "critical" : "good"}
        />
        <StatTile label="Captured volume" value={money(volume)} note={`${kpis.avgFailedAttempts.toFixed(1)} avg attempts on failures`} />
      </div>
    </Panel>
  );
}

function VolumeTable({ buckets }: { buckets: HourBucket[] }) {
  return (
    <DataTable
      caption="Hourly transaction volume, successful and failed"
      rows={buckets}
      rowKey={(b) => b.hour}
      columns={[
        { key: "hour", header: "Hour (UTC)", render: (b) => `${b.label}:00` },
        { key: "ok", header: "Successful", numeric: true, render: (b) => b.successful },
        { key: "failed", header: "Failed", numeric: true, render: (b) => b.failed },
      ]}
    />
  );
}

/**
 * Stacked hourly volume. One chart, one y-axis. Successful and failed are the
 * two parts of the same total, separated by a 2px surface gap.
 * A table view is always one button away, and replaces the chart outright when
 * the plan asks for it.
 */
export function VolumeTrend({ density, preferTables }: ComponentProps) {
  const data = usePayments((s) => s.data);
  const [asTable, setAsTable] = useState(false);
  const [hover, setHover] = useState<number | null>(null);
  const hours = density === "compact" ? 24 : density === "comfortable" ? 18 : 12;
  const buckets = useMemo(
    () => (data ? hourlyVolume(data.transactions, data.now, hours) : []),
    [data, hours],
  );
  // The incident window: from the hour the main failure pattern started. Drawn
  // as a shaded band with a dashed start line, named in the legend and in the
  // chart's text alternative. Only when there is a real pattern.
  const pattern = useMemo(() => (data ? dominantFailurePattern(data.transactions) : null), [data]);
  if (!data) return null;

  const showTable = preferTables || asTable;
  const patternStart = pattern ? Math.floor(Date.parse(pattern.since) / 3600_000) * 3600_000 : null;
  const bandFrom = patternStart === null ? -1 : buckets.findIndex((b) => Date.parse(b.hour) >= patternStart);
  const incident = pattern
    ? `${pattern.gateway} ${failureLabel(pattern.code).toLowerCase()}s on BIN ${pattern.issuerBin} since ${clockUTC(pattern.since)}`
    : null;
  const max = Math.max(1, ...buckets.map((b) => b.successful + b.failed));
  const W = 720;
  const H = 200;
  const padL = 34;
  const padB = 22;
  const slot = (W - padL) / Math.max(1, buckets.length);
  // Thin marks: capped so a short window does not turn the bars into slabs.
  const barW = Math.max(6, Math.min(20, slot - 8));
  const totalFailed = buckets.reduce((s, b) => s + b.failed, 0);
  const totalOk = buckets.reduce((s, b) => s + b.successful, 0);
  const summary =
    `Stacked bar chart of transaction volume for the last ${buckets.length} hours. ${totalOk} successful and ${totalFailed} failed in total. Peak hour volume ${max}.` +
    (incident && bandFrom >= 0 ? ` Shaded from ${buckets[bandFrom].label}:00: incident, ${incident}.` : "");

  return (
    <Panel
      title="Volume by hour"
      subtitle={`Last ${buckets.length} hours, UTC`}
      morphKey="volume-trend"
      actions={
        preferTables ? null : (
          <Button variant="quiet" onClick={() => setAsTable((v) => !v)} ariaPressed={asTable}>
            {asTable ? "View chart" : "View as table"}
          </Button>
        )
      }
    >
      {/* A list, one item per key: sibling spans read as "SuccessfulFailed". */}
      <ul aria-label="Legend" className="flex flex-wrap items-center" style={{ gap: "var(--gap)" }}>
        {[
          { label: "Successful", color: "var(--series-1)" },
          { label: "Failed", color: "var(--series-2)" },
        ].map((s) => (
          <li key={s.label} className="inline-flex items-center gap-1.5" style={{ fontSize: "var(--fs-small)" }}>
            <span aria-hidden="true" className="inline-block h-2.5 w-2.5 rounded-sm" style={{ background: s.color }} />
            <span style={{ color: "var(--text-secondary)" }}>{s.label}</span>
          </li>
        ))}
        {incident && bandFrom >= 0 && !showTable ? (
          <li className="inline-flex items-center gap-1.5" style={{ fontSize: "var(--fs-small)" }}>
            <span
              aria-hidden="true"
              className="inline-block h-2.5 w-3.5"
              style={{ background: "color-mix(in srgb, var(--status-critical) 14%, transparent)", borderInlineStart: "2px dashed var(--status-critical)" }}
            />
            <span className="font-medium" style={{ color: "var(--status-critical-ink)" }}>
              Incident: {incident}
            </span>
          </li>
        ) : null}
      </ul>

      {showTable ? (
        <VolumeTable buckets={buckets} />
      ) : (
        <div className="relative min-w-0">
          <svg
            viewBox={`0 0 ${W} ${H}`}
            className="h-auto w-full"
            role="img"
            aria-label={summary}
            onMouseLeave={() => setHover(null)}
          >
            {[0, 0.5, 1].map((f) => {
              const y = 8 + (H - padB - 8) * (1 - f);
              return (
                <g key={f}>
                  <line x1={padL} x2={W} y1={y} y2={y} stroke="var(--grid)" strokeWidth="1" />
                  <text x={padL - 6} y={y + 4} textAnchor="end" fontSize="11" fill="var(--text-secondary)">
                    {Math.round(max * f)}
                  </text>
                </g>
              );
            })}
            <line x1={padL} x2={W} y1={H - padB} y2={H - padB} stroke="var(--axis)" strokeWidth="1" />
            {bandFrom >= 0 ? (
              <g aria-hidden="true">
                <rect
                  x={padL + bandFrom * slot}
                  y={0}
                  width={W - (padL + bandFrom * slot)}
                  height={H - padB}
                  fill="color-mix(in srgb, var(--status-critical) 9%, transparent)"
                />
                <line
                  x1={padL + bandFrom * slot}
                  x2={padL + bandFrom * slot}
                  y1={0}
                  y2={H - padB}
                  stroke="var(--status-critical)"
                  strokeWidth="1.5"
                  strokeDasharray="4 3"
                />
              </g>
            ) : null}

            {buckets.map((b, i) => {
              const plotH = H - padB - 8;
              const x = padL + i * slot + (slot - barW) / 2;
              const failedH = (b.failed / max) * plotH;
              const okH = (b.successful / max) * plotH;
              const okY = H - padB - okH;
              const failedY = okY - failedH - (failedH > 0 && okH > 0 ? 2 : 0);
              return (
                <g key={b.hour}>
                  {okH > 0 ? (
                    <rect x={x} y={okY} width={barW} height={okH} rx="4" fill="var(--series-1)" />
                  ) : null}
                  {failedH > 0 ? (
                    <rect x={x} y={failedY} width={barW} height={Math.max(2, failedH)} rx="4" fill="var(--series-2)" />
                  ) : null}
                  <rect
                    x={padL + i * slot}
                    y={0}
                    width={slot}
                    height={H - padB}
                    fill="transparent"
                    onMouseEnter={() => setHover(i)}
                  />
                  {i % (buckets.length > 14 ? 4 : 3) === 0 ? (
                    <text
                      x={x + barW / 2}
                      y={H - padB + 14}
                      textAnchor="middle"
                      fontSize="11"
                      fill="var(--text-secondary)"
                    >
                      {b.label}
                    </text>
                  ) : null}
                </g>
              );
            })}
          </svg>
          {hover !== null && buckets[hover] ? (
            <div
              className="pointer-events-none absolute left-0 top-0 rounded-[var(--radius)] border px-2 py-1"
              style={{
                borderColor: "var(--border)",
                background: "var(--surface-1)",
                fontSize: "var(--fs-small)",
              }}
            >
              <strong>{buckets[hover].label}:00 UTC</strong> · {buckets[hover].successful} successful ·{" "}
              {buckets[hover].failed} failed
            </div>
          ) : null}
        </div>
      )}
    </Panel>
  );
}

const SEVERITY_TONE: Record<string, StatusTone> = { critical: "critical", warning: "warning", info: "neutral" };

export function AlertsFeed({ density }: ComponentProps) {
  const data = usePayments((s) => s.data);
  if (!data) return null;
  const rows = data.alerts.slice(0, ROWS_PER_DENSITY[density]);

  return (
    <Panel title="Alerts" subtitle={`${data.alerts.length} in the last 72 hours`} morphKey="alerts-feed">
      {rows.length === 0 ? (
        <EmptyState title="No alerts" />
      ) : (
        <ul className="flex flex-col" style={{ gap: "calc(var(--gap) / 2)" }}>
          {rows.map((a) => (
            <li
              key={a.id}
              className="mdk-cell flex flex-wrap items-center justify-between rounded-[var(--radius)] border"
              style={{
                gap: "calc(var(--gap) / 2)",
                padding: "calc(var(--pad) / 1.5)",
                borderColor: "transparent",
                background: "var(--surface-2)",
                // A critical alert gets a red edge; the badge still says "critical" in words.
                boxShadow: a.severity === "critical" ? "inset 3px 0 0 var(--status-critical)" : undefined,
              }}
            >
              {/* Two paragraphs with a real space after the badge: as sibling
                  spans NVDA read "BIN 52489125 min ago". */}
              <p className="min-w-0" style={{ fontSize: "var(--fs-small)" }}>
                <span style={{ marginInlineEnd: "calc(var(--gap) / 4)" }}>
                  <StatusBadge tone={SEVERITY_TONE[a.severity] ?? "neutral"} label={a.severity} />
                </span>
                {/* The space is part of the title's own text: a lone " " after the badge was dropped. */}
                {` ${a.title}`}
              </p>
              <p style={{ fontSize: "var(--fs-small)", color: "var(--text-secondary)" }}>
                {sinceLabel(a.ts, data.now)} · {clockUTC(a.ts)}
              </p>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}
