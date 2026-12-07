import { z } from "zod";
import type { IntentId } from "@/lib/schema";

/**
 * Preference memory: what this viewer said to suggestions, per task.
 *
 * Kept in this browser's localStorage only (D-05: never sent anywhere). It
 * changes only *whether and how soon a suggestion is offered*. It never
 * applies a layout by itself: a remembered "yes" is not consent for today.
 *
 *   muted    — turned down at least twice, more often than accepted:
 *              this kind of suggestion is not offered for this task again.
 *   welcomed — accepted more often than turned down: offered sooner, and the
 *              banner says the viewer chose it before.
 *
 * Undoing an accepted suggestion counts as turning it down, as it does for
 * the in-session cooldown.
 */

export type SuggestionCause = "device" | "behavior";
export type Outcome = "accepted" | "declined" | "undone";
export type Stance = "none" | "welcomed" | "muted";

const TallySchema = z.object({ accepted: z.number().int().min(0), declined: z.number().int().min(0) });
export const MemorySchema = z.object({
  v: z.literal(1),
  /** Key: `${intentId}|${cause}`. */
  entries: z.record(z.string(), TallySchema),
});
export type PrefMemory = z.infer<typeof MemorySchema>;
export type Tally = z.infer<typeof TallySchema>;

export const STORAGE_KEY = "morphdesk.suggestion-memory.v1";
export const MUTE_AFTER = 2;

export const emptyMemory = (): PrefMemory => ({ v: 1, entries: {} });
const keyOf = (intentId: IntentId, cause: SuggestionCause) => `${intentId}|${cause}`;

export function tallyOf(mem: PrefMemory, intentId: IntentId, cause: SuggestionCause): Tally {
  return mem.entries[keyOf(intentId, cause)] ?? { accepted: 0, declined: 0 };
}

export function remember(mem: PrefMemory, intentId: IntentId, cause: SuggestionCause, outcome: Outcome): PrefMemory {
  const t = tallyOf(mem, intentId, cause);
  const next =
    outcome === "accepted"
      ? { ...t, accepted: t.accepted + 1 }
      : outcome === "declined"
        ? { ...t, declined: t.declined + 1 }
        : // Undone: the earlier "yes" is taken back and becomes a "no".
          { accepted: Math.max(0, t.accepted - 1), declined: t.declined + 1 };
  return { ...mem, entries: { ...mem.entries, [keyOf(intentId, cause)]: next } };
}

export function stanceOf(mem: PrefMemory, intentId: IntentId, cause: SuggestionCause): Stance {
  const t = tallyOf(mem, intentId, cause);
  if (t.declined >= MUTE_AFTER && t.declined > t.accepted) return "muted";
  if (t.accepted >= 1 && t.accepted > t.declined) return "welcomed";
  return "none";
}

type KeyValueStore = Pick<Storage, "getItem" | "setItem" | "removeItem">;

const browserStorage = (): KeyValueStore | null => {
  try {
    return typeof window === "undefined" ? null : window.localStorage;
  } catch {
    return null; // storage blocked (private mode, policy): memory lasts this page only
  }
};

/** Anything unreadable or of another shape is ignored, never trusted. */
export function loadMemory(storage: KeyValueStore | null = browserStorage()): PrefMemory {
  try {
    const raw = storage?.getItem(STORAGE_KEY);
    if (!raw) return emptyMemory();
    const parsed = MemorySchema.safeParse(JSON.parse(raw));
    return parsed.success ? parsed.data : emptyMemory();
  } catch {
    return emptyMemory();
  }
}

export function saveMemory(mem: PrefMemory, storage: KeyValueStore | null = browserStorage()) {
  try {
    if (Object.keys(mem.entries).length === 0) storage?.removeItem(STORAGE_KEY);
    else storage?.setItem(STORAGE_KEY, JSON.stringify(mem));
  } catch {
    // Quota or policy: keep the in-memory copy, which still works this session.
  }
}
