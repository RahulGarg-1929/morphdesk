import { IntentIdSchema, type IntentId, type IntentPlan } from "@/lib/schema";
import { DEFAULT_INTENT, INTENTS } from "@/domains/payments-ops/intents";
import type { IntentDef } from "@/lib/domain";

/** Below this, the matcher asks instead of guessing. */
export const CONFIDENCE_FLOOR = 0.35;

/** Lowercase, strip punctuation, drop very short tokens. */
export function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .split(/\s+/)
    .filter((t) => t.length > 1);
}

/**
 * Deliberately crude suffix stripping, not a real stemmer: it only has to make
 * "failures"/"failed"/"failing" meet at "fail", and it must be predictable.
 */
export function stem(token: string): string {
  return token.replace(/(ingly|edly|ing|ies|ed|es|s|ly|e)$/u, "");
}

function scoreIntent(def: IntentDef, tokens: string[], raw: string): number {
  const stems = tokens.map(stem);
  let score = 0;
  const used = new Set<string>();
  for (const [term, weight] of Object.entries(def.keywords)) {
    const key = stem(term);
    if (used.has(key)) continue;
    if (stems.some((s) => s.startsWith(key) || key.startsWith(s))) {
      score += weight;
      used.add(key);
    }
  }
  for (const phrase of def.phrases) {
    if (raw.includes(phrase)) score += 2;
  }
  return score;
}

function readSlots(raw: string): IntentPlan["slots"] {
  const slots: IntentPlan["slots"] = {};
  if (/\btoday\b|\blast (24|few) hours?\b|\bright now\b/.test(raw)) slots.timeframe = "today";
  else if (/\b(this )?week\b|\blast 7 days\b/.test(raw)) slots.timeframe = "7d";
  else if (/\bmonth\b|\blast 30 days\b/.test(raw)) slots.timeframe = "30d";
  if (/\bcritical\b|\burgent\b|\bsevere\b|\bp1\b/.test(raw)) slots.severity = "high";
  const entity = raw.match(/\b(novapay|bharatgate|payarc)\b/) ?? raw.match(/\bbin\s*(\d{6})\b/);
  if (entity) slots.entity = entity[1] ?? entity[0];
  return slots;
}

/**
 * Deterministic intent resolution. Always available, with no network call:
 * this is the default path, and the LLM in T11 is an optional enhancement
 * that must agree with this schema or be discarded.
 */
export function matchIntent(
  text: string,
  intents: IntentDef[] = INTENTS,
  fallback: IntentId = DEFAULT_INTENT,
): IntentPlan {
  const raw = text.toLowerCase().trim();
  const tokens = tokenize(raw);
  const scored = intents.map((def) => ({ def, score: scoreIntent(def, tokens, raw) }))
    .sort((a, b) => b.score - a.score || a.def.id.localeCompare(b.def.id));

  const best = scored[0];
  // Saturating score -> confidence, so one strong keyword never reads as certainty.
  const confidence = best.score / (best.score + 2.5);

  if (best.score === 0 || confidence < CONFIDENCE_FLOOR) {
    return {
      intentId: best.score === 0 ? fallback : best.def.id,
      confidence: Number(confidence.toFixed(3)),
      slots: readSlots(raw),
      source: "matcher",
      rawText: text.slice(0, 500),
      clarify: scored.slice(0, 3).map((s) => IntentIdSchema.parse(s.def.id)),
    };
  }

  return {
    intentId: best.def.id,
    confidence: Number(confidence.toFixed(3)),
    slots: readSlots(raw),
    source: "matcher",
    rawText: text.slice(0, 500),
  };
}
