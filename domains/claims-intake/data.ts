/**
 * Synthetic insurance claims for the intake desk. No real people, policies or
 * insurers: ids are made up and nobody is named. Pure and seeded, so the same
 * seed and clock always give the same claims (tests rely on that).
 */

export const CLAIM_TYPES = ["motor", "health", "property", "travel"] as const;
export type ClaimType = (typeof CLAIM_TYPES)[number];

export const TYPE_LABELS: Record<ClaimType, string> = {
  motor: "Motor",
  health: "Health",
  property: "Property",
  travel: "Travel",
};

/** Documents an intake desk needs before a claim of each type can be decided. */
export const REQUIRED_DOCS: Record<ClaimType, string[]> = {
  motor: ["Claim form", "Driving licence", "Vehicle registration", "Repair estimate"],
  health: ["Claim form", "Discharge summary", "Hospital bills", "ID proof"],
  property: ["Claim form", "Photos of the damage", "Repair estimate", "Proof of ownership"],
  travel: ["Claim form", "Tickets", "Incident report"],
};

export type Decision = "fast_track" | "adjuster" | "review";

export interface Claim {
  id: string;
  policy: string;
  type: ClaimType;
  /** Rupees. */
  amount: number;
  policyLimit: number;
  receivedAt: string;
  incidentAt: string;
  policyStart: string;
  channel: "App" | "Branch" | "Email";
  city: string;
  docsReceived: string[];
  /** Earlier claims on the same policy in the 90 days before this one. */
  priorClaims90d: number;
}

export interface ClaimsData {
  now: string;
  claims: Claim[];
}

export const DEFAULT_CLAIMS_SEED = 20261207;

const DAY = 86_400_000;
const HOUR = 3_600_000;
const CITIES = ["Pune", "Jaipur", "Kochi", "Indore", "Lucknow", "Nagpur", "Surat", "Mysuru"];
const CHANNELS: Claim["channel"][] = ["App", "Branch", "Email"];
const LIMITS: Record<ClaimType, number> = { motor: 500_000, health: 1_000_000, property: 2_000_000, travel: 300_000 };

function prng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 0x100000000;
  };
}

/**
 * The three oldest claims (CLM-1001 to 1003) are fixed, so the demo always has
 * one of each kind:
 * ready to fast-track, missing documents, and with risk signals.
 * The rest are random.
 */
export function generateClaims(seed: number = DEFAULT_CLAIMS_SEED, now: Date = new Date()): ClaimsData {
  const rnd = prng(seed);
  const pick = <T,>(xs: readonly T[]): T => xs[Math.floor(rnd() * xs.length)];
  const t = now.getTime();
  const iso = (ms: number) => new Date(ms).toISOString();
  const claims: Claim[] = [];

  const fixed: Omit<Claim, "id" | "policy">[] = [
    {
      type: "motor", amount: 42_500, policyLimit: LIMITS.motor, receivedAt: iso(t - 80 * HOUR),
      incidentAt: iso(t - 3 * DAY), policyStart: iso(t - 400 * DAY), channel: "App", city: "Pune",
      docsReceived: [...REQUIRED_DOCS.motor], priorClaims90d: 0,
    },
    {
      type: "health", amount: 186_000, policyLimit: LIMITS.health, receivedAt: iso(t - 78 * HOUR),
      incidentAt: iso(t - 6 * DAY), policyStart: iso(t - 900 * DAY), channel: "Branch", city: "Jaipur",
      docsReceived: ["Claim form", "ID proof"], priorClaims90d: 0,
    },
    {
      type: "property", amount: 1_740_000, policyLimit: LIMITS.property, receivedAt: iso(t - 76 * HOUR),
      incidentAt: iso(t - 40 * DAY), policyStart: iso(t - 150 * DAY), channel: "Email", city: "Kochi",
      docsReceived: [...REQUIRED_DOCS.property], priorClaims90d: 2,
    },
  ];
  for (const f of fixed) claims.push({ id: "", policy: "", ...f });

  for (let i = 0; i < 33; i++) {
    const type = pick(CLAIM_TYPES);
    const limit = LIMITS[type];
    const received = t - Math.floor(rnd() * 72) * HOUR - Math.floor(rnd() * 60) * 60_000;
    const lag = rnd() < 0.12 ? 31 + Math.floor(rnd() * 30) : Math.floor(rnd() * 10);
    const incident = received - lag * DAY - Math.floor(rnd() * 20) * HOUR;
    const young = rnd() < 0.1;
    const docs = REQUIRED_DOCS[type].filter(() => rnd() < 0.8);
    claims.push({
      id: "",
      policy: "",
      type,
      amount: Math.round((rnd() < 0.1 ? 0.8 + rnd() * 0.2 : 0.02 + rnd() * 0.4) * limit / 100) * 100,
      policyLimit: limit,
      receivedAt: iso(received),
      incidentAt: iso(incident),
      policyStart: iso(incident - (young ? 5 + Math.floor(rnd() * 20) : 60 + Math.floor(rnd() * 1500)) * DAY),
      channel: pick(CHANNELS),
      city: pick(CITIES),
      docsReceived: docs.includes("Claim form") ? docs : ["Claim form", ...docs],
      priorClaims90d: rnd() < 0.1 ? 2 + Math.floor(rnd() * 2) : rnd() < 0.3 ? 1 : 0,
    });
  }

  // Waiting longest first: an intake queue is worked oldest first.
  claims.sort((a, b) => a.receivedAt.localeCompare(b.receivedAt));
  claims.forEach((c, i) => {
    c.id = `CLM-${1001 + i}`;
    c.policy = `POL-${String(Math.floor(rnd() * 900_000) + 100_000)}`;
  });
  return { now: iso(t), claims };
}

export function missingDocs(claim: Claim): string[] {
  return REQUIRED_DOCS[claim.type].filter((d) => !claim.docsReceived.includes(d));
}

export interface RiskSignal {
  code: string;
  label: string;
  detail: string;
}

/**
 * Plain rules, not a model and not a verdict: each one is a reason a person
 * should look more closely, shown with the numbers that triggered it.
 */
export function riskSignals(claim: Claim): RiskSignal[] {
  const out: RiskSignal[] = [];
  const policyAgeDays = Math.floor((Date.parse(claim.incidentAt) - Date.parse(claim.policyStart)) / DAY);
  if (policyAgeDays < 30) {
    out.push({ code: "NEW_POLICY", label: "New policy", detail: `Incident ${policyAgeDays} days after the policy started (under 30).` });
  }
  const share = claim.amount / claim.policyLimit;
  if (share >= 0.8) {
    out.push({ code: "NEAR_LIMIT", label: "Close to the limit", detail: `Claimed ${Math.round(share * 100)}% of the policy limit (80% or more).` });
  }
  if (claim.priorClaims90d >= 2) {
    out.push({ code: "REPEAT", label: "Repeat claims", detail: `${claim.priorClaims90d} earlier claims on this policy in 90 days (2 or more).` });
  }
  const lagDays = Math.floor((Date.parse(claim.receivedAt) - Date.parse(claim.incidentAt)) / DAY);
  if (lagDays > 30) {
    out.push({ code: "LATE", label: "Reported late", detail: `Reported ${lagDays} days after the incident (over 30).` });
  }
  return out;
}

/** Fast-track only when nothing is missing and no rule fired. */
export function canFastTrack(claim: Claim): boolean {
  return missingDocs(claim).length === 0 && riskSignals(claim).length === 0;
}

export function inr(amount: number): string {
  return `₹${amount.toLocaleString("en-IN")}`;
}

export function ageLabel(iso: string, nowIso: string): string {
  const hours = Math.max(0, Math.floor((Date.parse(nowIso) - Date.parse(iso)) / HOUR));
  if (hours < 1) return "under an hour";
  if (hours < 48) return `${hours} h`;
  return `${Math.floor(hours / 24)} days`;
}

export const DECISION_LABELS: Record<Decision, string> = {
  fast_track: "Fast-tracked for payment",
  adjuster: "Assigned to an adjuster",
  review: "Referred for review",
};
