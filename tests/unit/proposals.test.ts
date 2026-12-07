import { beforeEach, describe, expect, it } from "vitest";
import { useMorph } from "@/lib/morph/store";
import { COOLDOWN_MS, freshHysteresis, gate, isStructuralChange, summarize } from "@/lib/morph/proposals";
import { buildPlan } from "@/lib/planner/plan";
import { checkContract } from "@/lib/planner/validate";
import { ctx, desktop, phone } from "../helpers";
import type { ContextSnapshot, IntentPlan } from "@/lib/schema";
import { emptyMemory, remember, stanceOf } from "@/lib/prefs/memory";

const intent: IntentPlan = { intentId: "investigate_failures", confidence: 1, slots: {}, source: "scenario" };
const planFor = (context: ContextSnapshot) => buildPlan({ intent, context });

const reset = () =>
  useMorph.setState({
    plan: null,
    contract: null,
    activeStage: 0,
    history: [],
    pinned: false,
    lastAnnouncement: "",
    proposal: null,
    hysteresis: freshHysteresis(),
    memory: emptyMemory(),
  });

const T0 = 1_000_000;

describe("proposal rules (pure)", () => {
  it("a phone layout is a structural change; reduced motion alone is not", () => {
    const base = planFor(desktop);
    expect(isStructuralChange(base, planFor(phone))).toBe(true);
    expect(isStructuralChange(base, planFor(ctx({ reducedMotion: true })))).toBe(false);
  });

  it("the gate closes for a cooldown after a dismissal, then stops after two", () => {
    let h = freshHysteresis();
    expect(gate(h, "device", false, T0).open).toBe(true);
    h = { ...h, device: { dismissals: 1, cooldownUntil: T0 + COOLDOWN_MS } };
    expect(gate(h, "device", false, T0 + 1).open).toBe(false);
    expect(gate(h, "device", false, T0 + COOLDOWN_MS).open).toBe(true);
    // Another cause is unaffected.
    expect(gate(h, "behavior", false, T0 + 1).open).toBe(true);
    h = { ...h, device: { dismissals: 2, cooldownUntil: 0 } };
    expect(gate(h, "device", false, T0 + 10 * COOLDOWN_MS)).toEqual({ open: false, why: "stopped" });
  });

  it("pinned blocks every inferred suggestion", () => {
    expect(gate(freshHysteresis(), "device", true, T0)).toEqual({ open: false, why: "pinned" });
  });

  it("the summary uses the planner's own reasons, both new and withdrawn", () => {
    const toPhone = summarize(planFor(desktop), planFor(phone));
    expect(toPhone.reasons.map((r) => r.code)).toContain("MOTOR_COARSE");
    expect(toPhone.headline).toMatch(/focus flow/);
    const back = summarize(planFor(phone), planFor(desktop));
    expect(back.reasons.some((r) => r.message.startsWith("No longer applies"))).toBe(true);
  });
});

describe("morph controller: inferred changes", () => {
  beforeEach(reset);

  it("never applies a structural device change silently; it proposes it", () => {
    const base = planFor(desktop);
    useMorph.getState().apply(base, "explicit");
    useMorph.getState().offer(planFor(phone), "device", T0);
    const s = useMorph.getState();
    expect(s.plan?.id).toBe(base.id);
    expect(s.proposal?.status).toBe("proposed");
    expect(checkContract(s.proposal!.plan).ok).toBe(true);
  });

  it("applies a non-structural change (reduced motion) straight away", () => {
    useMorph.getState().apply(planFor(desktop), "explicit");
    useMorph.getState().offer(planFor(ctx({ reducedMotion: true })), "device", T0);
    const s = useMorph.getState();
    expect(s.plan?.a11y.motion).toBe("reduced");
    expect(s.proposal).toBeNull();
  });

  it("accept applies the proposed plan exactly, and undo restores the old one", () => {
    const base = planFor(desktop);
    const target = planFor(phone);
    useMorph.getState().apply(base, "explicit");
    useMorph.getState().offer(target, "device", T0);
    useMorph.getState().accept();
    expect(useMorph.getState().plan?.id).toBe(target.id);
    expect(useMorph.getState().proposal?.status).toBe("applied");
    useMorph.getState().undo(T0);
    expect(useMorph.getState().plan).toEqual(base);
    // Undoing an accepted suggestion counts as a "no".
    expect(useMorph.getState().hysteresis.device.dismissals).toBe(1);
  });

  it("decline keeps the layout, cools down, and stops after two", () => {
    const base = planFor(desktop);
    useMorph.getState().apply(base, "explicit");

    useMorph.getState().offer(planFor(phone), "device", T0);
    useMorph.getState().decline(T0);
    expect(useMorph.getState().plan?.id).toBe(base.id);
    expect(useMorph.getState().lastAnnouncement).toMatch(/Kept the current layout/);

    // Within the cooldown: nothing is proposed.
    useMorph.getState().offer(planFor(phone), "device", T0 + 1000);
    expect(useMorph.getState().proposal).toBeNull();

    // After it: proposed again; a second "no" stops this cause for the session.
    useMorph.getState().offer(planFor(phone), "device", T0 + COOLDOWN_MS + 1);
    expect(useMorph.getState().proposal?.status).toBe("proposed");
    useMorph.getState().decline(T0 + COOLDOWN_MS + 1);
    expect(useMorph.getState().lastAnnouncement).toMatch(/No more suggestions/);
    useMorph.getState().offer(planFor(phone), "device", T0 + 100 * COOLDOWN_MS);
    expect(useMorph.getState().proposal).toBeNull();

    useMorph.getState().resetSuggestions();
    useMorph.getState().offer(planFor(phone), "device", T0 + 100 * COOLDOWN_MS);
    expect(useMorph.getState().proposal?.status).toBe("proposed");
  });

  it("withdraws the suggestion when the context goes back", () => {
    const base = planFor(desktop);
    useMorph.getState().apply(base, "explicit");
    useMorph.getState().offer(planFor(phone), "device", T0);
    useMorph.getState().offer(planFor(desktop), "device", T0);
    expect(useMorph.getState().proposal).toBeNull();
    expect(useMorph.getState().plan?.id).toBe(base.id);
  });

  it("pinning withdraws a pending suggestion and blocks new ones", () => {
    useMorph.getState().apply(planFor(desktop), "explicit");
    useMorph.getState().offer(planFor(phone), "device", T0);
    useMorph.getState().setPinned(true);
    expect(useMorph.getState().proposal).toBeNull();
    useMorph.getState().offer(planFor(phone), "device", T0);
    expect(useMorph.getState().proposal).toBeNull();
  });

  it("an explicit request clears a pending suggestion", () => {
    useMorph.getState().apply(planFor(desktop), "explicit");
    useMorph.getState().offer(planFor(phone), "device", T0);
    useMorph.getState().apply(buildPlan({ intent: { ...intent, intentId: "handle_dispute" }, context: desktop }), "explicit");
    expect(useMorph.getState().proposal).toBeNull();
  });
});

describe("morph controller: going-back detector and preference memory", () => {
  beforeEach(reset);
  const struggling = ctx({ behavior: { rageClicks: 0, misTaps: 0, dwellMsOnStep: 0, backtracks: 2 } });

  it("a behaviour signal is proposed, never applied, and says it is a simpler layout", () => {
    const base = planFor(desktop);
    useMorph.getState().apply(base, "explicit");
    useMorph.getState().offer(planFor(struggling), "behavior", T0);
    const s = useMorph.getState();
    expect(s.plan?.id).toBe(base.id);
    expect(s.proposal?.cause).toBe("behavior");
    expect(s.proposal?.reasons.map((r) => r.code)).toContain("COG_STRUGGLE");
    expect(s.proposal?.chosenBefore).toBe(false);
  });

  it("remembers accept, decline and undo per task", () => {
    useMorph.getState().apply(planFor(desktop), "explicit");
    useMorph.getState().offer(planFor(struggling), "behavior", T0);
    useMorph.getState().accept();
    expect(stanceOf(useMorph.getState().memory, "investigate_failures", "behavior")).toBe("welcomed");
    useMorph.getState().undo(T0);
    expect(stanceOf(useMorph.getState().memory, "investigate_failures", "behavior")).toBe("none");
    useMorph.getState().offer(planFor(struggling), "behavior", T0 + COOLDOWN_MS + 1);
    useMorph.getState().decline(T0 + COOLDOWN_MS + 1);
    expect(stanceOf(useMorph.getState().memory, "investigate_failures", "behavior")).toBe("muted");
  });

  it("a suggestion muted in an earlier visit is not offered, even with fresh session cooldowns", () => {
    let memory = remember(emptyMemory(), "investigate_failures", "behavior", "declined");
    memory = remember(memory, "investigate_failures", "behavior", "declined");
    useMorph.setState({ memory });
    useMorph.getState().apply(planFor(desktop), "explicit");
    useMorph.getState().offer(planFor(struggling), "behavior", T0);
    expect(useMorph.getState().proposal).toBeNull();
    // Device suggestions for the same task are separate.
    useMorph.getState().offer(planFor(phone), "device", T0);
    expect(useMorph.getState().proposal?.cause).toBe("device");
  });

  it("a welcomed suggestion is still only proposed, and says it was chosen before", () => {
    useMorph.setState({ memory: remember(emptyMemory(), "investigate_failures", "behavior", "accepted") });
    const base = planFor(desktop);
    useMorph.getState().apply(base, "explicit");
    useMorph.getState().offer(planFor(struggling), "behavior", T0);
    expect(useMorph.getState().plan?.id).toBe(base.id);
    expect(useMorph.getState().proposal?.chosenBefore).toBe(true);
  });

  it("turning suggestions back on forgets the remembered choices", () => {
    useMorph.setState({ memory: remember(emptyMemory(), "investigate_failures", "device", "declined") });
    useMorph.getState().resetSuggestions();
    expect(useMorph.getState().memory).toEqual(emptyMemory());
  });
});
