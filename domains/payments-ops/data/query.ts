import { RESOURCES, type PaymentsData, type Resource } from "./types";

export function isResource(value: string): value is Resource {
  return (RESOURCES as readonly string[]).includes(value);
}

const MAX_LIMIT = 500;

/**
 * Pure filter/limit logic behind GET /api/data/[resource].
 * Supported params: status, gateway, bin, from (ISO), txId, severity, limit.
 */
export function queryResource(data: PaymentsData, resource: Resource, params: URLSearchParams): unknown[] {
  const get = (k: string) => params.get(k) ?? undefined;
  const limitRaw = Number(get("limit"));
  const limit = Number.isFinite(limitRaw) && limitRaw > 0 ? Math.min(Math.floor(limitRaw), MAX_LIMIT) : 100;
  const from = get("from");
  // Invalid dates are ignored rather than throwing.
  const fromOk = from && !Number.isNaN(Date.parse(from)) ? from : undefined;

  let rows: Record<string, unknown>[];
  switch (resource) {
    case "transactions":
      rows = [...data.transactions].reverse() as unknown as Record<string, unknown>[]; // newest first
      break;
    case "events":
      rows = data.events as unknown as Record<string, unknown>[];
      break;
    case "settlements":
      rows = data.settlements as unknown as Record<string, unknown>[];
      break;
    case "disputes":
      rows = data.disputes as unknown as Record<string, unknown>[];
      break;
    case "alerts":
      rows = data.alerts as unknown as Record<string, unknown>[];
      break;
  }

  const eq = (field: string, value?: string) => (value ? (r: Record<string, unknown>) => r[field] === value : null);
  const filters = [
    eq("status", get("status")),
    eq("gateway", get("gateway")),
    eq("issuerBin", get("bin")),
    eq("txId", get("txId")),
    eq("severity", get("severity")),
    fromOk
      ? (r: Record<string, unknown>) => {
          const ts = (r.ts ?? r.openedAt ?? r.date) as string | undefined;
          return ts !== undefined && ts >= fromOk.slice(0, ts.length);
        }
      : null,
  ].filter((f): f is (r: Record<string, unknown>) => boolean => f !== null);

  return rows.filter((r) => filters.every((f) => f(r))).slice(0, limit);
}
