"use client";

import { useEffect, useState, type ReactNode } from "react";
import type { ContextSnapshot } from "@/lib/schema";
import { deriveNeeds, resolveContext } from "@/lib/planner/needs";
import { COOLDOWN_MS, gate, type Hysteresis } from "@/lib/morph/proposals";
import { BACK_TRIGGER, BACK_WINDOW_MS, recentBacks, type BackTracker } from "@/lib/signals/behavior";
import { stanceOf, tallyOf, type PrefMemory, type SuggestionCause } from "@/lib/prefs/memory";
import type { IntentId } from "@/lib/schema";
import { Button, controlStyle } from "@/ui/primitives";
import { readLook, readTheme, withCrossFade, writeLook, writeTheme, type LookChoice, type ThemeChoice } from "@/ui/theme";

export type Overrides = NonNullable<ContextSnapshot["overrides"]>;

const WIDTHS = [
  { label: "Desktop (1440 px)", w: 1440, h: 900 },
  { label: "Tablet (820 px)", w: 820, h: 1180 },
  { label: "Phone (390 px)", w: 390, h: 844 },
];
const ZOOMS = [1, 2, 3];

/**
 * Lets someone on a desktop see how the console adapts to other devices and
 * settings. A simulated change goes through exactly the same path as a real
 * one: planner, contract, then a suggestion banner. Nothing here is sent anywhere.
 */
export function SimulatePanel({
  device,
  overrides,
  onChange,
  hysteresis,
  pinned,
  onResetSuggestions,
  tracker,
  memory,
  intentId,
}: {
  device: ContextSnapshot;
  overrides: Overrides;
  onChange: (next: Overrides) => void;
  hysteresis: Hysteresis;
  pinned: boolean;
  onResetSuggestions: () => void;
  tracker: BackTracker;
  memory: PrefMemory;
  intentId: IntentId;
}) {
  const effective = resolveContext({ ...device, overrides });
  const needs = deriveNeeds({ ...device, overrides });
  const set = <K extends keyof Overrides>(key: K, value: Overrides[K] | undefined) => {
    const next = { ...overrides };
    if (value === undefined) delete next[key];
    else next[key] = value;
    onChange(next);
  };

  // A one-second clock while the panel is open, so a cooldown counts down.
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);
  const status = gate(hysteresis, "device", pinned, now);
  const backs = recentBacks(tracker, now);
  const memoryNote = (cause: SuggestionCause, name: string) => {
    const t = tallyOf(memory, intentId, cause);
    if (t.accepted + t.declined === 0) return null;
    const stance = stanceOf(memory, intentId, cause);
    const counts = `accepted ${t.accepted}, turned down ${t.declined}`;
    return stance === "muted"
      ? `${name}: ${counts}, so they are no longer offered for this task.`
      : stance === "welcomed"
        ? `${name}: ${counts}, so ${cause === "behavior" ? "one step back is enough to offer it" : "the banner says you chose it before"}.`
        : `${name}: ${counts}.`;
  };
  const remembered = [memoryNote("device", "Device suggestions"), memoryNote("behavior", "Simpler-layout suggestions")].filter(
    (n): n is string => n !== null,
  );

  // Appearance is a display preference, not a planner input: it changes
  // colours only, so it is applied directly rather than proposed.
  // The panel only ever renders in the browser (the console waits for a real
  // device reading), so reading <html> here is safe.
  const [theme, setTheme] = useState<ThemeChoice>(readTheme);
  const [look, setLook] = useState<LookChoice>(readLook);

  const widthValue = overrides.viewport ? String(overrides.viewport.w) : "device";
  const zoomValue = overrides.zoom ? String(overrides.zoom) : "device";
  const pointerValue = overrides.pointer ?? "device";
  const simulated = Object.keys(overrides).length;

  return (
    <div
      id="simulate-panel"
      role="group"
      aria-labelledby="simulate-heading"
      className="mdk-panel rounded-[calc(var(--radius)+4px)] border"
      style={{ borderColor: "var(--border)", background: "var(--surface-1)", padding: "calc(var(--pad) / 1.2)" }}
    >
      <div className="flex flex-wrap items-baseline justify-between" style={{ gap: "var(--gap)" }}>
        <h2 id="simulate-heading" className="font-semibold" style={{ fontSize: "var(--fs)" }}>
          Simulate a device or setting
        </h2>
        <Button variant="quiet" onClick={() => onChange({})} disabled={simulated === 0}>
          Use this device again
        </Button>
      </div>
      <p style={{ fontSize: "var(--fs-small)", color: "var(--text-secondary)" }}>
        Changes go through the same planner and safety checks as a real device. Stays in this browser.
      </p>

      <div
        className="mt-2 grid"
        style={{ gap: "var(--gap)", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))" }}
      >
        <Field id="sim-width" label="Screen width">
          <select
            id="sim-width"
            value={widthValue}
            onChange={(e) => {
              const w = WIDTHS.find((x) => String(x.w) === e.target.value);
              set("viewport", w ? { w: w.w, h: w.h } : undefined);
            }}
            style={controlStyle}
            className="w-full rounded-[var(--radius)] border"
          >
            <option value="device">This device ({device.viewport.w} px)</option>
            {WIDTHS.map((w) => (
              <option key={w.w} value={w.w}>
                {w.label}
              </option>
            ))}
          </select>
        </Field>

        <Field id="sim-zoom" label="Browser zoom">
          <select
            id="sim-zoom"
            value={zoomValue}
            onChange={(e) => set("zoom", e.target.value === "device" ? undefined : Number(e.target.value))}
            style={controlStyle}
            className="w-full rounded-[var(--radius)] border"
          >
            <option value="device">This device ({Math.round(device.zoom * 100)}%)</option>
            {ZOOMS.map((z) => (
              <option key={z} value={z}>
                {z * 100}%
              </option>
            ))}
          </select>
        </Field>

        <Field id="sim-pointer" label="Pointer">
          <select
            id="sim-pointer"
            value={pointerValue}
            onChange={(e) => set("pointer", e.target.value === "device" ? undefined : (e.target.value as "coarse" | "fine"))}
            style={controlStyle}
            className="w-full rounded-[var(--radius)] border"
          >
            <option value="device">This device ({device.pointer === "coarse" ? "touch" : "mouse"})</option>
            <option value="fine">Mouse or trackpad</option>
            <option value="coarse">Touch</option>
          </select>
        </Field>

        <Field id="sim-theme" label="Appearance">
          <select
            id="sim-theme"
            value={theme}
            onChange={(e) => {
              const next = e.target.value as ThemeChoice;
              withCrossFade(() => writeTheme(next));
              setTheme(next);
            }}
            style={controlStyle}
            className="w-full rounded-[var(--radius)] border"
          >
            <option value="system">This device&apos;s setting</option>
            <option value="light">Light</option>
            <option value="dark">Dark</option>
          </select>
        </Field>

        <Field id="sim-look" label="Style">
          <select
            id="sim-look"
            value={look}
            onChange={(e) => {
              const next = e.target.value as LookChoice;
              withCrossFade(() => writeLook(next));
              setLook(next);
            }}
            style={controlStyle}
            className="w-full rounded-[var(--radius)] border"
          >
            <option value="glass">Glass</option>
            <option value="ledger">Ledger (paper and graphite)</option>
          </select>
        </Field>
      </div>

      <fieldset className="mt-2 flex flex-wrap" style={{ gap: "calc(var(--gap) / 2) var(--gap)" }}>
        <legend className="font-medium" style={{ fontSize: "var(--fs-small)" }}>
          Settings
        </legend>
        <Toggle
          id="sim-keyboard"
          label="Keyboard only"
          checked={effective.keyboardOnly}
          onChange={(v) => set("keyboardOnly", v === device.keyboardOnly ? undefined : v)}
        />
        <Toggle
          id="sim-contrast"
          label="More contrast"
          checked={effective.prefersContrast === "more"}
          onChange={(v) => {
            const value = v ? "more" : "no-preference";
            set("prefersContrast", value === device.prefersContrast ? undefined : value);
          }}
        />
        <Toggle
          id="sim-motion"
          label="Reduce motion"
          checked={effective.reducedMotion}
          onChange={(v) => set("reducedMotion", v === device.reducedMotion ? undefined : v)}
        />
        <Toggle
          id="sim-savedata"
          label="Data saver"
          checked={effective.saveData === true}
          onChange={(v) => set("saveData", v === (device.saveData === true) ? undefined : v)}
        />
      </fieldset>

      <div className="mt-2" style={{ fontSize: "var(--fs-small)" }}>
        <p>
          <span className="font-medium">What the planner infers: </span>
          {needs.provenance.length === 0
            ? "no special needs, so the default layout for the task."
            : needs.provenance.map((r) => r.message).join(" ")}
        </p>
        <p className="mt-1 flex flex-wrap items-center" style={{ gap: "calc(var(--gap) / 2)", color: "var(--text-secondary)" }}>
          <span>
            Layout suggestions:{" "}
            {status.open
              ? "on. A change that moves things is suggested first, never applied silently."
              : status.why === "pinned"
                ? "off while the layout is pinned."
                : status.why === "cooldown"
                  ? `paused for ${Math.min(COOLDOWN_MS / 1000, Math.max(1, Math.ceil(((status.until ?? now) - now) / 1000)))} s because you turned one down.`
                  : "off for this session because you turned two down."}
          </span>
          {!status.open && status.why !== "pinned" && !remembered ? (
            <Button variant="quiet" onClick={onResetSuggestions}>
              Turn suggestions back on
            </Button>
          ) : null}
        </p>
        <p className="mt-1" style={{ color: "var(--text-secondary)" }}>
          Going back (to an earlier step, or Undo): {backs} in the last {BACK_WINDOW_MS / 60_000} minutes. At {BACK_TRIGGER}, a
          simpler layout is suggested, never applied.
        </p>
        {remembered.length > 0 ? (
          <div className="mt-1 flex flex-wrap items-center" style={{ gap: "calc(var(--gap) / 2)", color: "var(--text-secondary)" }}>
            <p>
              Remembered in this browser for this task. {remembered.join(" ")}
            </p>
            <Button variant="quiet" onClick={onResetSuggestions}>
              Forget my choices
            </Button>
          </div>
        ) : null}
      </div>
    </div>
  );
}

function Field({ id, label, children }: { id: string; label: string; children: ReactNode }) {
  return (
    <div className="flex min-w-0 flex-col" style={{ gap: "calc(var(--gap) / 3)" }}>
      <label htmlFor={id} className="font-medium" style={{ fontSize: "var(--fs-small)" }}>
        {label}
      </label>
      {children}
    </div>
  );
}

function Toggle({ id, label, checked, onChange }: { id: string; label: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <label
      htmlFor={id}
      className="inline-flex items-center"
      style={{ gap: "calc(var(--gap) / 3)", minHeight: "var(--target)", fontSize: "var(--fs-small)" }}
    >
      <input
        id={id}
        type="checkbox"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
        style={{ width: 20, height: 20, accentColor: "var(--accent-solid)" }}
      />
      {label}
    </label>
  );
}
