import { NextRequest, NextResponse } from "next/server";
import type { Hex } from "viem";
import {
  accountAddress, completeLogin, currentWallet, loginChallenge, requestOrigin, sessionSeconds, signOut,
  withWorkspace, workspaceBody, workspaceCookie, WorkspaceError,
} from "@/lib/workspace-auth";

export const dynamic = "force-dynamic";
const headers = { "Cache-Control": "private, no-store" };
function failure(error: unknown) {
  return error instanceof WorkspaceError ? NextResponse.json({ error: error.message }, { status: error.status, headers }) :
    NextResponse.json({ error: "Workspace storage is unavailable." }, { status: 503, headers });
}

export async function GET(request: NextRequest) {
  const token = request.cookies.get(workspaceCookie)?.value;
  if (!token) return NextResponse.json({ wallet: null }, { headers });
  try {
    return NextResponse.json({ wallet: await withWorkspace(client => currentWallet(client, token)) }, { headers });
  } catch (error) { return failure(error); }
}

export async function POST(request: NextRequest) {
  try {
    const origin = requestOrigin(request);
    const data = await workspaceBody(request);
    if (data.action === "challenge") {
      const address = accountAddress(data.wallet);
      const chainId = data.chainId;
      if (typeof chainId !== "number" || !Number.isSafeInteger(chainId) || chainId < 1) throw new WorkspaceError("Select a valid wallet chain.");
      return NextResponse.json(await withWorkspace(client => loginChallenge(client, address, origin, chainId)), { headers });
    }
    if (data.action === "verify" && typeof data.nonce === "string" && /^[a-f0-9]{32}$/.test(data.nonce) &&
        typeof data.signature === "string" && /^0x[a-fA-F0-9]{130}$/.test(data.signature)) {
      const { nonce, signature } = data;
      const oldToken = request.cookies.get(workspaceCookie)?.value;
      const signed = await withWorkspace(async client => {
        const session = await completeLogin(client, nonce, signature as Hex, origin);
        await signOut(client, oldToken);
        return session;
      });
      const response = NextResponse.json({ wallet: signed.wallet }, { headers });
      response.cookies.set(workspaceCookie, signed.token, { path: "/", sameSite: "strict", httpOnly: true,
        secure: origin.protocol === "https:", maxAge: sessionSeconds });
      return response;
    }
    throw new WorkspaceError("Provide a wallet challenge or its EIP-191 signature.");
  } catch (error) { return failure(error); }
}

export async function DELETE(request: NextRequest) {
  try {
    const origin = requestOrigin(request);
    await withWorkspace(client => signOut(client, request.cookies.get(workspaceCookie)?.value));
    const response = NextResponse.json({ wallet: null }, { headers });
    response.cookies.set(workspaceCookie, "", { path: "/", sameSite: "strict", httpOnly: true, secure: origin.protocol === "https:", maxAge: 0 });
    return response;
  } catch (error) { return failure(error); }
}
