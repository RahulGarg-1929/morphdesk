import {
  FAILURE_CODES,
  GATEWAYS,
  type Alert,
  type Dispute,
  type FailureCode,
  type Gateway,
  type PaymentsData,
  type Settlement,
  type Transaction,
  type TxEvent,
} from "./types";

/** Small deterministic PRNG (mulberry32): same seed, same sequence. */
function makeRng(seed: number) {
  let a = seed >>> 0;
  const next = () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return {
    next,
    int: (min: number, max: number) => Math.floor(next() * (max - min + 1)) + min,
    pick: <T>(items: readonly T[]): T => items[Math.floor(next() * items.length)],
  };
}

const HOUR = 3600_000;
const DAY = 24 * HOUR;
const MERCHANTS = ["Kiran Groceries", "UrbanCart", "FlyEasy Travels", "Sutra Pharmacy", "CloudNest SaaS", "Roti Express"];
const BINS = ["411111", "524891", "607432", "353011", "652150", "438857"];
/** The incident the demo story is built around: NovaPay timeouts on BIN 524891 in the last 4 hours. */
const SPIKE = { gateway: "NovaPay" as Gateway, bin: "524891", hours: 4 };

const day = (ms: number) => new Date(ms).toISOString().slice(0, 10);

export const DEFAULT_SEED = 42;

/**
 * Generates a synthetic payments dataset relative to `now`.
 * Pure: the same (seed, now) always gives the same output.
 */
export function generateData(seed: number = DEFAULT_SEED, now: Date = new Date()): PaymentsData {
  const rng = makeRng(seed);
  const nowMs = now.getTime();

  // 1. Transactions: a week of baseline traffic plus extra volume during the incident window.
  const raw: Omit<Transaction, "id">[] = [];
  const push = (ts: number, inSpikeWindow: boolean) => {
    // Incident traffic is concentrated on purpose so the demo story is clear: ~40% of extra
    // volume in the window hits the affected gateway and BIN.
    const concentrated = inSpikeWindow && rng.next() < 0.4;
    const gateway = concentrated ? SPIKE.gateway : rng.pick(GATEWAYS);
    const issuerBin = concentrated ? SPIKE.bin : rng.pick(BINS);
    const inSpike = inSpikeWindow && gateway === SPIKE.gateway && issuerBin === SPIKE.bin;
    const failRoll = rng.next();
    const failed = inSpike ? failRoll < 0.8 : failRoll < 0.06;
    const pending = !failed && ts > nowMs - 10 * 60_000 && rng.next() < 0.3;
    let failureCode: FailureCode | undefined;
    if (failed) {
      failureCode = inSpike && rng.next() < 0.85 ? "TIMEOUT" : rng.pick(FAILURE_CODES);
    }
    raw.push({
      ts: new Date(ts).toISOString(),
      amount: Math.max(100, Math.round(Math.exp(6 + rng.next() * 4))),
      gateway,
      issuerBin,
      merchant: rng.pick(MERCHANTS),
      status: failed ? "failed" : pending ? "pending" : "success",
      failureCode,
      attempts: failed ? rng.int(1, 3) : 1,
    });
  };
  for (let i = 0; i < 2000; i++) push(nowMs - Math.floor(rng.next() * 7 * DAY), false);
  for (let i = 0; i < 160; i++) push(nowMs - Math.floor(rng.next() * SPIKE.hours * HOUR), true);

  raw.sort((a, b) => (a.ts < b.ts ? -1 : a.ts > b.ts ? 1 : 0));
  const transactions: Transaction[] = raw.map((t, i) => ({ id: `tx_${String(i + 1).padStart(5, "0")}`, ...t }));

  // 2. Events: a short chain per transaction, so a selected tx has a timeline.
  const events: TxEvent[] = [];
  for (const t of transactions) {
    const base = new Date(t.ts).getTime();
    const add = (offsetMs: number, type: TxEvent["type"], detail: string) =>
      events.push({ id: `${t.id}_e${events.length}`, txId: t.id, ts: new Date(base + offsetMs).toISOString(), type, detail });
    add(0, "created", `Payment of ₹${t.amount} created for ${t.merchant}`);
    add(400, "auth_requested", `Sent to ${t.gateway} (BIN ${t.issuerBin})`);
    if (t.status === "failed") {
      for (let r = 1; r < t.attempts; r++) add(r * 2500, "retry", `Retry ${r} via ${t.gateway}`);
      add(t.attempts * 2500 + 600, "auth_failed", `Failed: ${t.failureCode}`);
    } else if (t.status === "success") {
      add(1200, "auth_succeeded", "Authorised");
    }
  }

  // 3. Settlements: per gateway per day; roughly one in six is deliberately off.
  const sums = new Map<string, number>();
  for (const t of transactions) {
    if (t.status !== "success") continue;
    const key = `${t.gateway}|${t.ts.slice(0, 10)}`;
    sums.set(key, (sums.get(key) ?? 0) + t.amount);
  }
  const settlements: Settlement[] = [];
  for (let d = 1; d <= 6; d++) {
    const date = day(nowMs - d * DAY);
    for (const gateway of GATEWAYS) {
      const expected = sums.get(`${gateway}|${date}`) ?? 0;
      const off = rng.next() < 1 / 6;
      const received = off ? Math.max(0, expected - rng.int(200, 5000)) : expected;
      settlements.push({
        id: `st_${date}_${gateway}`,
        gateway,
        date,
        expected,
        received,
        status: received === expected ? "matched" : "mismatch",
      });
    }
  }

  // 4. Disputes: raised against older successful transactions.
  const older = transactions.filter((t) => t.status === "success" && new Date(t.ts).getTime() < nowMs - DAY);
  const disputes: Dispute[] = [];
  for (let i = 0; i < 24; i++) {
    const tx = rng.pick(older);
    const opened = new Date(tx.ts).getTime() + rng.int(1, 3) * DAY;
    const status = rng.next() < 0.6 ? "open" : rng.next() < 0.5 ? "won" : "lost";
    disputes.push({
      id: `dp_${String(i + 1).padStart(3, "0")}`,
      txId: tx.id,
      openedAt: new Date(Math.min(opened, nowMs)).toISOString(),
      dueDate: new Date(opened + 7 * DAY).toISOString(),
      amount: tx.amount,
      reason: rng.pick(["fraud_claim", "not_received", "duplicate_charge", "wrong_amount"] as const),
      status,
    });
  }

  // 5. Alerts: one tied to the incident, the rest background noise.
  const alerts: Alert[] = [
    {
      id: "al_001",
      ts: new Date(nowMs - 25 * 60_000).toISOString(),
      severity: "critical",
      title: `${SPIKE.gateway}: timeout rate above 30% for BIN ${SPIKE.bin}`,
      gateway: SPIKE.gateway,
    },
  ];
  const noise = ["Settlement file delayed", "Chargeback ratio rising", "Elevated 3DS challenge rate", "Webhook retries increased"];
  for (let i = 0; i < 9; i++) {
    alerts.push({
      id: `al_${String(i + 2).padStart(3, "0")}`,
      ts: new Date(nowMs - rng.int(1, 72) * HOUR).toISOString(),
      severity: rng.pick(["info", "warning"] as const),
      title: rng.pick(noise),
      gateway: rng.pick(GATEWAYS),
    });
  }
  alerts.sort((a, b) => (a.ts < b.ts ? 1 : -1));

  return { seed, now: now.toISOString(), transactions, events, settlements, disputes, alerts };
}
