export const GATEWAYS = ["NovaPay", "BharatGate", "PayArc"] as const;
export type Gateway = (typeof GATEWAYS)[number];

export const FAILURE_CODES = [
  "ISSUER_DECLINE",
  "TIMEOUT",
  "3DS_FAILED",
  "FRAUD_RULE",
  "INSUFFICIENT_FUNDS",
] as const;
export type FailureCode = (typeof FAILURE_CODES)[number];

export type TxStatus = "success" | "failed" | "pending";

export interface Transaction {
  id: string;
  /** ISO timestamp (UTC). */
  ts: string;
  /** Whole rupees. */
  amount: number;
  gateway: Gateway;
  issuerBin: string;
  merchant: string;
  status: TxStatus;
  failureCode?: FailureCode;
  attempts: number;
}

export interface TxEvent {
  id: string;
  txId: string;
  ts: string;
  type: "created" | "auth_requested" | "auth_succeeded" | "auth_failed" | "retry" | "settled";
  detail: string;
}

export interface Settlement {
  id: string;
  gateway: Gateway;
  /** YYYY-MM-DD (UTC). */
  date: string;
  expected: number;
  received: number;
  status: "matched" | "mismatch";
}

export interface Dispute {
  id: string;
  txId: string;
  openedAt: string;
  dueDate: string;
  amount: number;
  reason: "fraud_claim" | "not_received" | "duplicate_charge" | "wrong_amount";
  status: "open" | "won" | "lost";
}

export interface Alert {
  id: string;
  ts: string;
  severity: "info" | "warning" | "critical";
  title: string;
  gateway?: Gateway;
}

export interface PaymentsData {
  seed: number;
  /** Reference time the data was generated against. */
  now: string;
  transactions: Transaction[];
  events: TxEvent[];
  settlements: Settlement[];
  disputes: Dispute[];
  alerts: Alert[];
}

export const RESOURCES = ["transactions", "events", "settlements", "disputes", "alerts"] as const;
export type Resource = (typeof RESOURCES)[number];
