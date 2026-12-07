"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Button, DataTable, EmptyState, Field, Panel, StatTile, StatusBadge, controlStyle } from "@/ui/primitives";
import { ROWS_PER_DENSITY } from "@/ui/density";
import type { ComponentProps } from "@/lib/domain";
import { useClaims } from "./store";
import {
  CLAIM_TYPES,
  DECISION_LABELS,
  REQUIRED_DOCS,
  TYPE_LABELS,
  ageLabel,
  canFastTrack,
  inr,
  missingDocs,
  riskSignals,
  type Claim,
  type Decision,
} from "./data";

const small = { fontSize: "var(--fs-small)" } as const;
const muted = { fontSize: "var(--fs-small)", color: "var(--text-secondary)" } as const;

function useSelected(): Claim | undefined {
  const data = useClaims((s) => s.data);
  const id = useClaims((s) => s.selectedClaimId);
  return data?.claims.find((c) => c.id === id);
}

function useDecisionOf(claimId: string | undefined) {
  return useClaims((s) => s.decisions.find((d) => d.claimId === claimId));
}

function NoClaim({ title, morphKey }: { title: string; morphKey: string }) {
  return (
    <Panel title={title} morphKey={morphKey}>
      <EmptyState title="No claim selected" hint="Choose Open on a row in New claims." />
    </Panel>
  );
}

export function IntakeSummary() {
  const data = useClaims((s) => s.data);
  const decisions = useClaims((s) => s.decisions);
  const stats = useMemo(() => {
    const decided = new Set(decisions.map((d) => d.claimId));
    const waiting = (data?.claims ?? []).filter((c) => !decided.has(c.id));
    return {
      waiting: waiting.length,
      missing: waiting.filter((c) => missingDocs(c).length > 0).length,
      flagged: waiting.filter((c) => riskSignals(c).length > 0).length,
      oldest: waiting[0],
    };
  }, [data, decisions]);
  if (!data) return null;

  return (
    <Panel title="Intake at a glance" subtitle="Claims received in the last 4 days" morphKey="intake-summary">
      <div className="grid" style={{ gap: "var(--gap)", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 9.5rem), 1fr))" }}>
        <StatTile label="Waiting for a decision" value={String(stats.waiting)} note={`${decisions.length} decided this session`} />
        <StatTile
          label="Missing documents"
          value={String(stats.missing)}
          note={stats.missing > 0 ? "Cannot be decided yet" : "None"}
          tone={stats.missing > 0 ? "warning" : "good"}
        />
        <StatTile
          label="With risk signals"
          value={String(stats.flagged)}
          note={stats.flagged > 0 ? "Need a closer look" : "None"}
          tone={stats.flagged > 0 ? "serious" : "good"}
        />
        <StatTile label="Oldest waiting" value={stats.oldest ? ageLabel(stats.oldest.receivedAt, data.now) : "None"} note={stats.oldest?.id} />
      </div>
    </Panel>
  );
}

export function ClaimsQueue({ density }: ComponentProps) {
  const data = useClaims((s) => s.data);
  const selectedId = useClaims((s) => s.selectedClaimId);
  const selectClaim = useClaims((s) => s.selectClaim);
  const decisions = useClaims((s) => s.decisions);
  const [type, setType] = useState("all");
  const [showAll, setShowAll] = useState(false);

  const filtered = useMemo(
    () => (data?.claims ?? []).filter((c) => type === "all" || c.type === type),
    [data, type],
  );
  const limit = ROWS_PER_DENSITY[density];
  const rows = showAll ? filtered.slice(0, 40) : filtered.slice(0, limit);
  const decisionOf = (id: string) => decisions.find((d) => d.claimId === id);

  return (
    <Panel
      title="New claims"
      subtitle={`${filtered.length} claims, waiting longest first`}
      morphKey="claims-queue"
      actions={
        <Field label="Claim type" id="claims-type">
          <select id="claims-type" value={type} onChange={(e) => setType(e.target.value)} className="rounded-[var(--radius)] border" style={controlStyle}>
            <option value="all">All types</option>
            {CLAIM_TYPES.map((t) => (
              <option key={t} value={t}>
                {TYPE_LABELS[t]}
              </option>
            ))}
          </select>
        </Field>
      }
    >
      <DataTable
        caption="New claims, waiting longest first"
        rows={rows}
        rowKey={(c) => c.id}
        selectedKey={selectedId}
        selectLabel="Open"
        onSelect={(c) => selectClaim(c.id)}
        empty="No claims of this type."
        columns={[
          // Type under the id, and the id never broken at its hyphen: a phone
          // keeps the status and the Open button on screen.
          {
            key: "id",
            header: "Claim",
            render: (c) => (
              <>
                <p className="whitespace-nowrap font-medium">{c.id}</p>
                <p style={{ color: "var(--text-secondary)" }}>{TYPE_LABELS[c.type]}</p>
              </>
            ),
          },
          ...(density === "spacious"
            ? []
            : [{ key: "waiting", header: "Waiting", render: (c: Claim) => (data ? ageLabel(c.receivedAt, data.now) : "") }]),
          { key: "amount", header: "Amount", numeric: true, render: (c) => <span className="whitespace-nowrap">{inr(c.amount)}</span> },
          {
            key: "status",
            header: "Status",
            render: (c) => {
              const d = decisionOf(c.id);
              if (d) return <StatusBadge tone="good" label={DECISION_LABELS[d.decision]} />;
              if (missingDocs(c).length > 0) return <StatusBadge tone="warning" label="Documents missing" />;
              if (riskSignals(c).length > 0) return <StatusBadge tone="serious" label="Risk signals" />;
              return <StatusBadge tone="neutral" label="Ready to decide" />;
            },
          },
        ]}
      />
      {filtered.length > limit ? (
        <Button variant="quiet" onClick={() => setShowAll((v) => !v)} ariaPressed={showAll}>
          {showAll ? `Show top ${limit}` : `Show more (${Math.min(filtered.length, 40) - limit} more)`}
        </Button>
      ) : null}
    </Panel>
  );
}

export function ClaimDetail() {
  const claim = useSelected();
  const now = useClaims((s) => s.data?.now);
  if (!claim || !now) return <NoClaim title="Claim details" morphKey="claim-detail" />;

  const fields: [string, string][] = [
    ["Claim", claim.id],
    ["Policy", claim.policy],
    ["Type", TYPE_LABELS[claim.type]],
    ["Amount claimed", inr(claim.amount)],
    ["Policy limit", inr(claim.policyLimit)],
    ["Incident", new Date(claim.incidentAt).toISOString().slice(0, 10)],
    ["Received", `${ageLabel(claim.receivedAt, now)} ago, by ${claim.channel}`],
    ["City", claim.city],
  ];
  return (
    <Panel title="Claim details" subtitle={claim.id} morphKey="claim-detail">
      <dl className="grid grid-cols-2 lg:grid-cols-4" style={{ gap: "var(--gap)" }}>
        {fields.map(([k, v]) => (
          <div key={k} className="min-w-0">
            <dt style={muted}>{k}</dt>
            <dd className="truncate font-medium" style={small}>
              {v}
            </dd>
          </div>
        ))}
      </dl>
    </Panel>
  );
}

export function DocumentChecklist() {
  const claim = useSelected();
  const requested = useClaims((s) => (claim ? s.docRequests[claim.id] : undefined));
  const requestDocs = useClaims((s) => s.requestDocs);
  if (!claim) return <NoClaim title="Documents" morphKey="document-checklist" />;

  const missing = missingDocs(claim);
  return (
    <Panel title="Documents" subtitle={`${REQUIRED_DOCS[claim.type].length - missing.length} of ${REQUIRED_DOCS[claim.type].length} received`} morphKey="document-checklist">
      <ul className="flex flex-col" style={{ gap: "calc(var(--gap) / 3)" }}>
        {REQUIRED_DOCS[claim.type].map((doc) => {
          const has = !missing.includes(doc);
          return (
            <li key={doc} className="flex flex-wrap items-center justify-between" style={{ ...small, gap: "var(--gap)" }}>
              <p>{doc}</p>
              <p>
                <StatusBadge tone={has ? "good" : "warning"} label={has ? "Received" : "Missing"} />
              </p>
            </li>
          );
        })}
      </ul>
      {missing.length > 0 ? (
        <>
          <Button onClick={() => requestDocs(claim.id)} disabled={Boolean(requested)}>
            {requested ? "Request sent" : `Request ${missing.length} missing`}
          </Button>
          <p aria-live="polite" style={muted}>
            {requested ? `Asked the policyholder for: ${missing.join(", ")}. (Simulated: nothing is sent.)` : "A claim with missing documents cannot be fast-tracked."}
          </p>
        </>
      ) : (
        <p style={muted}>Everything required for a {TYPE_LABELS[claim.type].toLowerCase()} claim is here.</p>
      )}
    </Panel>
  );
}

export function RiskSignals() {
  const claim = useSelected();
  if (!claim) return <NoClaim title="Risk signals" morphKey="risk-signals" />;
  const signals = riskSignals(claim);
  return (
    <Panel title="Risk signals" subtitle="Fixed rules, not a verdict" morphKey="risk-signals">
      {signals.length === 0 ? (
        <p style={small}>
          <StatusBadge tone="good" label="No rule fired" />
        </p>
      ) : (
        <ul className="flex flex-col" style={{ gap: "calc(var(--gap) / 2)" }}>
          {signals.map((s) => (
            <li key={s.code} className="flex flex-col" style={{ gap: "calc(var(--gap) / 4)" }}>
              <p>
                <StatusBadge tone="serious" label={s.label} />
              </p>
              <p style={small}>{s.detail}</p>
            </li>
          ))}
        </ul>
      )}
      <p style={muted}>Checked: policy under 30 days old, 80% or more of the limit, 2 or more claims in 90 days, reported over 30 days late.</p>
    </Panel>
  );
}

export function TriageDecision() {
  const claim = useSelected();
  const decide = useClaims((s) => s.decide);
  const existing = useDecisionOf(claim?.id);
  const [confirming, setConfirming] = useState<Decision | null>(null);
  const [lastChoice, setLastChoice] = useState<Decision | null>(null);
  const buttons = useRef<HTMLDivElement>(null);

  // The buttons pressed here are replaced by the confirm step and back again,
  // so focus is moved on purpose; otherwise it falls to the page body and a
  // keyboard user is sent back to the top.
  useEffect(() => {
    if (!lastChoice) return;
    const row = buttons.current;
    if (!row) return;
    const target = confirming
      ? row.querySelector<HTMLButtonElement>("button")
      : row.querySelector<HTMLButtonElement>(`[data-choice="${lastChoice}"] button:not([disabled])`) ?? row.querySelector<HTMLButtonElement>("button:not([disabled])");
    target?.focus();
  }, [confirming, lastChoice]);

  if (!claim) return <NoClaim title="Decision" morphKey="triage-decision" />;

  const fastOk = canFastTrack(claim);
  const options: { id: Decision; label: string }[] = [
    { id: "fast_track", label: "Fast-track for payment" },
    { id: "adjuster", label: "Assign to an adjuster" },
    { id: "review", label: "Refer for review" },
  ];
  const commit = (d: Decision) => {
    decide(claim.id, d);
    setConfirming(null);
  };

  return (
    <Panel title="Decision" subtitle={claim.id} morphKey="triage-decision">
      <p style={muted}>
        {fastOk
          ? "Documents complete and no risk rule fired, so fast-track is available."
          : "Fast-track needs complete documents and no risk signals. Route it to a person instead."}
      </p>
      <div ref={buttons} className="flex flex-wrap" style={{ gap: "calc(var(--gap) / 2)" }}>
        {confirming ? (
          <>
            <Button variant="danger" onClick={() => commit(confirming)}>
              Confirm: {options.find((o) => o.id === confirming)?.label.toLowerCase()}
            </Button>
            <Button variant="quiet" onClick={() => setConfirming(null)}>
              Cancel
            </Button>
          </>
        ) : (
          options.map((o) => (
            <span key={o.id} data-choice={o.id} className="contents">
              <Button
                variant={o.id === "fast_track" && fastOk ? "primary" : "secondary"}
                disabled={o.id === "fast_track" && !fastOk}
                onClick={() => {
                  setLastChoice(o.id);
                  setConfirming(o.id);
                }}
              >
                {o.label}…
              </Button>
            </span>
          ))
        )}
      </div>
      <p aria-live="polite" style={muted}>
        {existing ? `${DECISION_LABELS[existing.decision]}: ${claim.id}. (Simulated: nothing is paid or sent.)` : "No decision yet."}
      </p>
    </Panel>
  );
}

export function RecentDecisions() {
  const decisions = useClaims((s) => s.decisions);
  return (
    <Panel title="Recent decisions" subtitle="This session" morphKey="recent-decisions">
      {decisions.length === 0 ? (
        <p style={muted}>No claims decided yet.</p>
      ) : (
        <ul className="flex flex-col" style={{ gap: "calc(var(--gap) / 3)" }}>
          {decisions.slice(0, 6).map((d) => (
            <li key={d.claimId} style={small}>
              <p>
                <strong>{d.claimId}</strong>
              </p>
              <p style={muted}>{DECISION_LABELS[d.decision]}</p>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}

/** Search across every claim: also the way back to anything the planner put in the drawer. */
export function ClaimsSearch() {
  const data = useClaims((s) => s.data);
  const selectClaim = useClaims((s) => s.selectClaim);
  const [term, setTerm] = useState("");
  const matches = useMemo(() => {
    const q = term.trim().toLowerCase();
    if (q.length < 2 || !data) return [];
    return data.claims
      .filter((c) => c.id.toLowerCase().includes(q) || c.policy.toLowerCase().includes(q) || c.city.toLowerCase().includes(q))
      .slice(0, 6);
  }, [term, data]);

  return (
    <Panel title="Find a claim" morphKey="global-search">
      <Field label="Claim, policy or city" id="claims-search-input" hint="For example CLM-1003 or Kochi.">
        <input
          id="claims-search-input"
          type="search"
          value={term}
          onChange={(e) => setTerm(e.target.value)}
          aria-describedby="claims-search-input-hint"
          className="w-full rounded-[var(--radius)] border"
          style={controlStyle}
        />
      </Field>
      <div aria-live="polite">
        {term.trim().length >= 2 ? (
          matches.length === 0 ? (
            <p style={muted}>No matches.</p>
          ) : (
            <ul className="flex flex-col" style={{ gap: "calc(var(--gap) / 3)" }}>
              {matches.map((c) => (
                <li key={c.id}>
                  <Button variant="quiet" fullWidth onClick={() => selectClaim(c.id)}>
                    {c.id}, {TYPE_LABELS[c.type]}, {c.city}
                  </Button>
                </li>
              ))}
            </ul>
          )
        ) : null}
      </div>
    </Panel>
  );
}
