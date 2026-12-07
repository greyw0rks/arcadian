import { NextResponse } from "next/server";
import { spendingAuthorized } from "@/agent/access";
import { configuredReviewStore } from "@/agent/store";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const headers = { "Cache-Control": "private, no-store" };
  if (!spendingAuthorized(request.headers.get("x-desk-token"), process.env.DESK_ACCESS_TOKEN)) {
    return NextResponse.json({ error: "Operator access is required." }, { status: 401, headers });
  }
  try {
    const store = await configuredReviewStore();
    try {
      return NextResponse.json({ reviews: await store.history() }, { headers });
    } finally {
      store.client.close();
    }
  } catch {
    return NextResponse.json({ error: "The review journal is unavailable." }, { status: 503, headers });
  }
}
