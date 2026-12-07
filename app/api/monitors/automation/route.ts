import { NextResponse } from "next/server";
import { spendingAuthorized } from "@/agent/access";
import { validReviewId } from "@/agent/store";
import { automationPolicy, initializeAutomation, readAutomation, setAutomation } from "@/lib/automatic-reviews";
import { withMonitor } from "@/lib/operator-monitor";

export const dynamic = "force-dynamic";
const response = (data: object, status = 200) => NextResponse.json(data, { status, headers: { "Cache-Control": "private, no-store" } });
const allowed = (request: Request) => spendingAuthorized(request.headers.get("x-desk-token"), process.env.DESK_ACCESS_TOKEN);
export async function GET(request: Request) {
  if (!allowed(request)) return response({ error: "Operator access is required." }, 401);
  try {
    return response(await withMonitor(async client => { await initializeAutomation(client); return readAutomation(client); }));
  } catch { return response({ error: "Automation journal is unavailable." }, 503); }
}
export async function POST(request: Request) {
  if (!allowed(request)) return response({ error: "Operator access is required." }, 401);
  let ruleId: string;
  let policy;
  try {
    const text = await request.text();
    if (text.length > 4096) return response({ error: "Request is too large." }, 413);
    const data = JSON.parse(text);
    if (!validReviewId(data?.ruleId)) return response({ error: "Choose a monitor rule." }, 400);
    ruleId = data.ruleId;
    if (data.enabled !== false && data.enabled !== true) return response({ error: "Explicitly enable or disable automation." }, 400);
    policy = data.enabled ? automationPolicy(data.policy) : null;
  } catch (error) { return response({ error: error instanceof SyntaxError ? "Invalid JSON." : (error as Error).message }, 400); }
  try {
    const result = await withMonitor(async client => { await initializeAutomation(client); return setAutomation(client, ruleId, policy); });
    return !result.rowsAffected && policy ? response({ error: "Monitor rule not found." }, 404) : response({ ruleId, enabled: policy !== null });
  } catch { return response({ error: "Could not update the automation journal." }, 503); }
}
