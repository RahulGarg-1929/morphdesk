import { describe, expect, it } from "vitest";
import { STORAGE_KEY, emptyMemory, loadMemory, remember, saveMemory, stanceOf, tallyOf } from "@/lib/prefs/memory";

const fakeStorage = () => {
  const data = new Map<string, string>();
  return {
    data,
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => void data.set(k, v),
    removeItem: (k: string) => void data.delete(k),
  };
};

describe("preference memory", () => {
  it("mutes a suggestion turned down twice for a task, and only for that task and cause", () => {
    let m = emptyMemory();
    m = remember(m, "investigate_failures", "behavior", "declined");
    expect(stanceOf(m, "investigate_failures", "behavior")).toBe("none");
    m = remember(m, "investigate_failures", "behavior", "declined");
    expect(stanceOf(m, "investigate_failures", "behavior")).toBe("muted");
    expect(stanceOf(m, "investigate_failures", "device")).toBe("none");
    expect(stanceOf(m, "handle_dispute", "behavior")).toBe("none");
  });

  it("welcomes a suggestion accepted more than declined; undo turns a yes into a no", () => {
    let m = remember(emptyMemory(), "triage_alerts", "device", "accepted");
    expect(stanceOf(m, "triage_alerts", "device")).toBe("welcomed");
    m = remember(m, "triage_alerts", "device", "undone");
    expect(tallyOf(m, "triage_alerts", "device")).toEqual({ accepted: 0, declined: 1 });
    expect(stanceOf(m, "triage_alerts", "device")).toBe("none");
  });

  it("round-trips through storage and ignores anything malformed", () => {
    const s = fakeStorage();
    const m = remember(emptyMemory(), "reconcile_settlement", "behavior", "accepted");
    saveMemory(m, s);
    expect(loadMemory(s)).toEqual(m);
    s.setItem(STORAGE_KEY, "{not json");
    expect(loadMemory(s)).toEqual(emptyMemory());
    s.setItem(STORAGE_KEY, JSON.stringify({ v: 1, entries: { x: { accepted: -3, declined: 0 } } }));
    expect(loadMemory(s)).toEqual(emptyMemory());
    saveMemory(emptyMemory(), s);
    expect(s.data.has(STORAGE_KEY)).toBe(false);
  });

  it("works with no storage at all (blocked or server side)", () => {
    expect(loadMemory(null)).toEqual(emptyMemory());
    expect(() => saveMemory(emptyMemory(), null)).not.toThrow();
  });
});
