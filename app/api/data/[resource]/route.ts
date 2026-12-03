import { NextRequest, NextResponse } from "next/server";
import { generateData, DEFAULT_SEED } from "@/domains/payments-ops/data/seed";
import { isResource, queryResource } from "@/domains/payments-ops/data/query";
import type { PaymentsData } from "@/domains/payments-ops/data/types";

// Dataset is rebuilt at most once per hour so "today" stays current but responses are stable.
let cache: { hour: number; data: PaymentsData } | null = null;

function getData(): PaymentsData {
  const hour = Math.floor(Date.now() / 3600_000);
  if (!cache || cache.hour !== hour) {
    cache = { hour, data: generateData(DEFAULT_SEED, new Date(hour * 3600_000)) };
  }
  return cache.data;
}

export async function GET(request: NextRequest, ctx: { params: Promise<{ resource: string }> }) {
  const { resource } = await ctx.params;
  if (!isResource(resource)) {
    return NextResponse.json({ error: `Unknown resource: ${resource}` }, { status: 404 });
  }
  const data = getData();
  const rows = queryResource(data, resource, request.nextUrl.searchParams);
  return NextResponse.json({ resource, now: data.now, count: rows.length, rows });
}
