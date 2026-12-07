import { NextResponse } from "next/server";
import { spendingAuthorized } from "@/agent/access";
import { addMonitor, monitorRule, readMonitor, withMonitor } from "@/lib/operator-monitor";
import { initializeAutomation } from "@/lib/automatic-reviews";
import { validReviewId } from "@/agent/store";

export const dynamic = "force-dynamic";
const headers = { "Cache-Control": "private, no-store" };
const response = (body: object, status = 200) => NextResponse.json(body, { status, headers });
const allowed = (request: Request) => spendingAuthorized(request.headers.get("x-desk-token"), process.env.DESK_ACCESS_TOKEN);

export async function GET(request: Request) {
  if (!allowed(request)) return response({ error: "Operator access is required." }, 401);
  try {
    return response(await withMonitor(readMonitor));
  } catch {
    return response({ error: "Monitoring storage is unavailable." }, 503);
  }
}

export async function POST(request: Request) {
  if (!allowed(request)) return response({ error: "Operator access is required." }, 401);
  let rule;
  try {
    const raw = await request.text();
    if (raw.length > 2048) return response({ error: "Request exceeds 2 KB." }, 413);
    rule = monitorRule(JSON.parse(raw));
  } catch (error) {
    return response({ error: error instanceof SyntaxError ? "Invalid JSON." : (error as Error).message }, 400);
  }
  try {
    const id = await withMonitor(client => addMonitor(client, rule));
    return id ? response({ id }, 201) : response({ error: "The journal has 100 active rules." }, 409);
  } catch {
    return response({ error: "Monitoring storage is unavailable." }, 503);
  }
}

export async function DELETE(request: Request) {
  if (!allowed(request)) return response({ error: "Operator access is required." }, 401);
  const id = new URL(request.url).searchParams.get("id");
  if (!validReviewId(id)) return response({ error: "Invalid rule ID." }, 400);
  try {
    const result = await withMonitor(async client => {
      await initializeAutomation(client);
      const [deleted] = await client.batch([
        { sql: "DELETE FROM arcadian_tvl_rules WHERE id = ?", args: [id!] },
        { sql: "DELETE FROM arc_auto_rules WHERE rule_id = ?", args: [id!] },
      ], "write");
      return deleted;
    });
    return result.rowsAffected === 1 ? response({ id }) : response({ error: "Rule not found." }, 404);
  } catch {
    return response({ error: "Monitoring storage is unavailable." }, 503);
  }
}
