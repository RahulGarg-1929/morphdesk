"use client";

import { create } from "zustand";
import { generateClaims, type ClaimsData, type Decision } from "./data";

export interface DecisionRecord {
  claimId: string;
  decision: Decision;
  at: string;
}

interface ClaimsState {
  status: "idle" | "loading" | "ready" | "error";
  error?: string;
  data: ClaimsData | null;
  selectedClaimId: string | null;
  /** Newest first. Lives here, not in a component, so a morph cannot lose it. */
  decisions: DecisionRecord[];
  docRequests: Record<string, string>;
  load: () => void;
  selectClaim: (id: string | null) => void;
  decide: (claimId: string, decision: Decision) => void;
  requestDocs: (claimId: string) => void;
}

/**
 * Claims are generated in the browser from a fixed seed: this domain needs no
 * server and no API route. The clock is read once, at load.
 */
export const useClaims = create<ClaimsState>((set, get) => ({
  status: "idle",
  data: null,
  selectedClaimId: null,
  decisions: [],
  docRequests: {},

  load: () => {
    if (get().status === "ready") return;
    const now = new Date();
    now.setSeconds(0, 0);
    set({ status: "ready", data: generateClaims(undefined, now), error: undefined });
  },
  selectClaim: (id) => set({ selectedClaimId: id }),
  decide: (claimId, decision) =>
    set((s) => ({
      decisions: [{ claimId, decision, at: new Date().toISOString() }, ...s.decisions.filter((d) => d.claimId !== claimId)],
    })),
  requestDocs: (claimId) => set((s) => ({ docRequests: { ...s.docRequests, [claimId]: new Date().toISOString() } })),
}));

export function useClaimsData() {
  const status = useClaims((s) => s.status);
  const error = useClaims((s) => s.error);
  const load = useClaims((s) => s.load);
  return { status, error, load };
}
