import { NextRequest, NextResponse } from "next/server";
import { requireCommandCenterOwner, commandCenterError } from "@/lib/command-center/server";

export const dynamic = "force-dynamic";
const headers = { "Cache-Control": "private, no-store", Vary: "Authorization" };
const endpoint = "https://gql.waveapps.com/graphql/public";
const query = "query LinkoteqConnectionProbe { businesses(page: 1, pageSize: 10) { edges { node { id name } } } }";

export async function GET(request: NextRequest) {
  try {
    await requireCommandCenterOwner(request.headers.get("authorization"));
  } catch (error) {
    const result = commandCenterError(error);
    return NextResponse.json({ error: result.error }, { status: result.status, headers });
  }
  const token = process.env.WAVE_ACCESS_TOKEN?.trim();
  if (!token) return NextResponse.json({ status: "not_configured" }, { status: 503, headers });
  try {
    const response = await fetch(endpoint, {
      method: "POST",
      headers: { Authorization: "Bearer " + token, "Content-Type": "application/json" },
      body: JSON.stringify({ query }),
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(10000),
    });
    if (!response.ok) {
      return NextResponse.json({ status: "wave_http_error", upstreamStatus: response.status }, { status: 502, headers });
    }
    const body = await response.json();
    if (body?.errors?.length) {
      return NextResponse.json({ status: "wave_graphql_error" }, { status: 502, headers });
    }
    const edges = body?.data?.businesses?.edges;
    if (!Array.isArray(edges) || !edges.every((edge: { node?: { id?: unknown; name?: unknown } } | null) =>
      typeof edge?.node?.id === "string" && typeof edge?.node?.name === "string")) {
      return NextResponse.json({ status: "unexpected_wave_response" }, { status: 502, headers });
    }
    // No raw provider payload, names, IDs, tokens or financial records returned.
    return NextResponse.json({ status: edges.length ? "business_read_verified" : "no_accessible_businesses",
      businessesReturned: edges.length, writeVerified: false }, { headers });
  } catch {
    return NextResponse.json({ status: "wave_request_failed" }, { status: 502, headers });
  }
}
