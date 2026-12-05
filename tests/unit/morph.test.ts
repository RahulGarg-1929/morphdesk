import { beforeEach, describe, expect, it } from "vitest";
import { describe as describeChange, useMorph, undoCheck } from "@/lib/morph/store";
import { buildPlan } from "@/lib/planner/plan";
import { matchIntent } from "@/lib/intent/matcher";
import { ctx, desktop, phone } from "../helpers";
import type { IntentPlan, LayoutPlan } from "@/lib/schema";

const intent = (id: IntentPlan["intentId"]): IntentPlan => ({ intentId: id, confidence: 1, slots: {}, source: "scenario" });
const planFor = (id: IntentPlan["intentId"], context = desktop) => buildPlan({ intent: intent(id), context });

const reset = () =>
  useMorph.setState({ plan: null, contract: null, activeStage: 0, history: [], pinned: false, lastAnnouncement: "" });

describe("morph controller", () => {
  beforeEach(reset);

  it("applies a valid plan and reports the contract", () => {
    useMorph.getState().apply(planFor("monitor_overview"), "explicit");
    const s = useMorph.getState();
    expect(s.plan?.archetype).toBe("dashboard");
    expect(s.contract?.ok).toBe(true);
  });

  it("announces what changed in words a screen reader can use", () => {
    useMorph.getState().apply(planFor("monitor_overview"), "explicit");
    useMorph.getState().apply(planFor("investigate_failures"), "explicit");
    const announcement = useMorph.getState().lastAnnouncement;
    expect(announcement).toMatch(/Layout changed/);
    expect(announcement).toMatch(/undo/i);
  });

  it("counts every announcement, so the same sentence twice is still spoken", () => {
    useMorph.getState().apply(planFor("monitor_overview"), "explicit");
    useMorph.getState().apply(planFor("investigate_failures"), "explicit");
    const before = useMorph.getState().announceSeq;
    useMorph.getState().undo();
    useMorph.getState().apply(planFor("investigate_failures"), "explicit");
    useMorph.getState().undo();
    const s = useMorph.getState();
    expect(s.lastAnnouncement).toBe("Previous layout restored.");
    expect(s.announceSeq).toBe(before + 3);
  });

  // From an NVDA pass: choosing a task, then pressing Enter on the same words
  // in the field, was announced as "Layout changed … 0 panels added, 0 moved"
  // and added an Undo step that restored an identical screen.
  it("asking again for what is already showing changes nothing and says so", () => {
    useMorph.getState().apply(planFor("monitor_overview"), "explicit");
    useMorph.getState().apply(planFor("investigate_failures"), "explicit");
    const { plan: shown, history } = useMorph.getState();
    // What the field holds after the scenario button, submitted with Enter.
    const typed = buildPlan({ intent: matchIntent("Investigate failed transactions"), context: desktop });
    expect(typed.id).not.toBe(shown!.id); // different inputs, same screen
    useMorph.getState().apply(typed, "explicit");
    const s = useMorph.getState();
    expect(s.history).toEqual(history);
    expect(s.lastAnnouncement).toBe("Already showing that: split detail, 4 steps.");
    s.undo();
    expect(useMorph.getState().plan?.archetype).toBe("dashboard");
  });

  it("an invisible change from the device is applied silently", () => {
    useMorph.getState().apply(planFor("investigate_failures"), "explicit");
    const seq = useMorph.getState().announceSeq;
    const same = buildPlan({ intent: intent("investigate_failures"), context: ctx({ viewport: { w: 1439, h: 900 } }) });
    useMorph.getState().apply(same, "device");
    expect(useMorph.getState().announceSeq).toBe(seq);
    expect(useMorph.getState().history).toHaveLength(0);
  });

  it("a spacing-only change is described as one, not as a layout change", () => {
    const from = planFor("investigate_failures");
    const to = planFor("investigate_failures", ctx({ keyboardOnly: true }));
    expect(to.density).not.toBe(from.density);
    expect(describeChange(to, from)).toMatch(/^Same layout, now with spacious spacing and \d+ pixel targets\. Press undo to go back\.$/);
    expect(describeChange(to, from)).not.toMatch(/0 panels/);
  });

  it("a re-offered suggestion is not announced again", () => {
    useMorph.getState().apply(planFor("investigate_failures"), "explicit");
    useMorph.getState().offer(planFor("investigate_failures", phone), "device");
    const seq = useMorph.getState().announceSeq;
    useMorph.getState().offer(planFor("investigate_failures", phone), "device");
    expect(useMorph.getState().announceSeq).toBe(seq);
  });

  it("undo restores the previous plan exactly", () => {
    const first = planFor("monitor_overview");
    useMorph.getState().apply(first, "explicit");
    useMorph.getState().apply(planFor("investigate_failures"), "explicit");
    expect(useMorph.getState().plan?.id).not.toBe(first.id);
    useMorph.getState().undo();
    expect(useMorph.getState().plan).toEqual(first);
    expect(useMorph.getState().contract?.ok).toBe(true);
  });

  it("a pinned layout ignores context changes but still obeys the viewer", () => {
    useMorph.getState().apply(planFor("investigate_failures"), "explicit");
    const pinnedId = useMorph.getState().plan?.id;
    useMorph.getState().setPinned(true);

    useMorph.getState().apply(planFor("investigate_failures", phone), "device");
    expect(useMorph.getState().plan?.id).toBe(pinnedId);

    useMorph.getState().apply(planFor("handle_dispute"), "explicit");
    expect(useMorph.getState().plan?.id).not.toBe(pinnedId);
  });

  it("never renders a plan that fails the contract: it keeps the last good one", () => {
    const good = planFor("investigate_failures");
    useMorph.getState().apply(good, "explicit");
    const broken: LayoutPlan = structuredClone(good);
    broken.id = "tampered";
    broken.stages[0].components = [];
    useMorph.getState().apply(broken, "explicit");
    expect(useMorph.getState().plan?.id).toBe(good.id);
    expect(useMorph.getState().lastAnnouncement).toMatch(/safety checks/);
  });

  it("re-applying the same plan is a no-op, so nothing flickers", () => {
    const p = planFor("investigate_failures");
    useMorph.getState().apply(p, "explicit");
    useMorph.getState().apply(planFor("investigate_failures"), "device");
    expect(useMorph.getState().history).toHaveLength(0);
  });

  it("keeps history bounded", () => {
    for (let i = 0; i < 30; i++) {
      useMorph.getState().apply(planFor(i % 2 === 0 ? "monitor_overview" : "investigate_failures", i % 3 === 0 ? desktop : ctx({ zoom: 1 + (i % 4) * 0.5 })), "explicit");
    }
    expect(useMorph.getState().history.length).toBeLessThanOrEqual(20);
  });

  it("I10 is reported only once there is something to undo", () => {
    expect(undoCheck({ history: [], plan: null })).toBeNull();
    useMorph.getState().apply(planFor("monitor_overview"), "explicit");
    expect(undoCheck(useMorph.getState())).toBeNull();
    useMorph.getState().apply(planFor("investigate_failures"), "explicit");
    const check = undoCheck(useMorph.getState());
    expect(check?.id).toBe("I10");
    expect(check?.ok).toBe(true);
  });
});
