"use client";

import { create } from "zustand";
import type { Alert, Dispute, Settlement, Transaction, TxEvent } from "./data/types";

export interface ActionLogEntry {
  id: string;
  ts: string;
  action: string;
  subject: string;
}

interface LoadedData {
  now: string;
  transactions: Transaction[];
  alerts: Alert[];
  settlements: Settlement[];
  disputes: Dispute[];
}

interface PaymentsState {
  status: "idle" | "loading" | "ready" | "error";
  error?: string;
  data: LoadedData | null;
  eventsByTx: Record<string, TxEvent[]>;
  selectedTxId: string | null;
  selectedDisputeId: string | null;
  actionLog: ActionLogEntry[];
  /** Draft text for the dispute-evidence form; kept here so a morph cannot lose it. */
  evidenceDraft: Record<string, string>;
  load: () => Promise<void>;
  hydrate: (data: LoadedData) => void;
  selectTx: (id: string | null) => Promise<void>;
  selectDispute: (id: string | null) => void;
  logAction: (action: string, subject: string) => void;
  setEvidenceDraft: (disputeId: string, text: string) => void;
}

async function fetchRows<T>(resource: string, query = ""): Promise<{ rows: T[]; now: string }> {
  const res = await fetch(`/api/data/${resource}${query}`);
  if (!res.ok) throw new Error(`${resource}: HTTP ${res.status}`);
  const body = (await res.json()) as { rows: T[]; now: string };
  return body;
}

export const usePayments = create<PaymentsState>((set, get) => ({
  status: "idle",
  data: null,
  eventsByTx: {},
  selectedTxId: null,
  selectedDisputeId: null,
  actionLog: [],
  evidenceDraft: {},

  load: async () => {
    if (get().status === "loading" || get().status === "ready") return;
    set({ status: "loading", error: undefined });
    try {
      const [tx, alerts, settlements, disputes] = await Promise.all([
        fetchRows<Transaction>("transactions", "?limit=500"),
        fetchRows<Alert>("alerts", "?limit=50"),
        fetchRows<Settlement>("settlements", "?limit=100"),
        fetchRows<Dispute>("disputes", "?limit=50"),
      ]);
      set({
        status: "ready",
        data: {
          now: tx.now,
          transactions: tx.rows,
          alerts: alerts.rows,
          settlements: settlements.rows,
          disputes: disputes.rows,
        },
      });
    } catch (err) {
      set({ status: "error", error: err instanceof Error ? err.message : "Could not load data" });
    }
  },

  hydrate: (data) => set({ status: "ready", data, error: undefined }),

  selectTx: async (id) => {
    set({ selectedTxId: id });
    if (!id || get().eventsByTx[id]) return;
    try {
      const { rows } = await fetchRows<TxEvent>("events", `?txId=${encodeURIComponent(id)}&limit=50`);
      set((s) => ({ eventsByTx: { ...s.eventsByTx, [id]: rows } }));
    } catch {
      // A missing timeline must not break the page; the panel shows its empty state.
      set((s) => ({ eventsByTx: { ...s.eventsByTx, [id]: [] } }));
    }
  },

  selectDispute: (id) => set({ selectedDisputeId: id }),

  logAction: (action, subject) =>
    set((s) => ({
      actionLog: [
        { id: `log_${s.actionLog.length + 1}`, ts: new Date().toISOString(), action, subject },
        ...s.actionLog,
      ],
    })),

  setEvidenceDraft: (disputeId, text) =>
    set((s) => ({ evidenceDraft: { ...s.evidenceDraft, [disputeId]: text } })),
}));
