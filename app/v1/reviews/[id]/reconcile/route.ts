import { NextRequest, NextResponse } from "next/server";
import { POST as reconcile } from "@/app/api/desk/reconcile/route";

export const maxDuration = 60;

export async function POST(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  let payload: Record<string, unknown>;
  try {
    const content = await request.text();
    if (Buffer.byteLength(content, "utf8") > 8192) return NextResponse.json({ reason: "Request exceeds 8 KiB." }, { status: 413 });
    payload = JSON.parse(content || "{}");
    if (!payload || typeof payload !== "object" || Array.isArray(payload)) throw new Error("Invalid body");
  } catch {
    return NextResponse.json({ reason: "Provide a JSON object." }, { status: 400 });
  }
  const { id } = await context.params;
  return reconcile(new NextRequest(request.url, {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-desk-token": request.headers.get("x-desk-token") ?? "" },
    body: JSON.stringify({ ...payload, requestId: id }),
  }));
}
