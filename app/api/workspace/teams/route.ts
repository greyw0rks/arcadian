import { NextRequest, NextResponse } from "next/server";
import { currentWallet, requestOrigin, withWorkspace, workspaceBody, workspaceCookie, WorkspaceError } from "@/lib/workspace-auth";
import { initializeTeams, listTeams, marketplace, marketplaceTemplate, teamActions, teamDetail } from "@/lib/team-workspaces";

export const dynamic = "force-dynamic";
async function respond(request: NextRequest, write: boolean) {
  const headers = { "Cache-Control": "private, no-store" };
  try {
    if (write) requestOrigin(request);
    const token = request.cookies.get(workspaceCookie)?.value;
    if (!token) throw new WorkspaceError("Sign in with your wallet.", 401);
    const result = await withWorkspace(async client => {
      const wallet = await currentWallet(client, token);
      if (!wallet) throw new WorkspaceError("Sign in with your wallet.", 401);
      await initializeTeams(client);
      const team = request.nextUrl.searchParams.get("team");
      if (write) return teamActions(client, wallet, await workspaceBody(request));
      const template = request.nextUrl.searchParams.get("template");
      if (template) return { template: await marketplaceTemplate(client, wallet, template) };
      if (team) return teamDetail(client, wallet, team);
      return { teams: await listTeams(client, wallet), templates: await marketplace(client, wallet) };
    });
    return NextResponse.json(result, { headers });
  } catch (error) {
    return error instanceof WorkspaceError ? NextResponse.json({ error: error.message }, { status: error.status, headers }) :
      NextResponse.json({ error: "Workspace storage or the requested action is unavailable." }, { status: 503, headers });
  }
}
export const GET = (request: NextRequest) => respond(request, false);
export const POST = (request: NextRequest) => respond(request, true);
