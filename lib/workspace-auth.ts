import { createHash, randomBytes } from "node:crypto";
import type { Client } from "@libsql/client";
import { getAddress, isAddress, verifyMessage, type Address, type Hex } from "viem";
import { createSiweMessage } from "viem/siwe";
import { configuredReviewStore } from "@/agent/store";

export const workspaceCookie = "arcadian_workspace";
export const sessionSeconds = 7 * 24 * 3600;
const challengeSeconds = 5 * 60;
const digest = (value: string) => createHash("sha256").update(value).digest("hex");

export class WorkspaceError extends Error {
  constructor(message: string, readonly status = 400) { super(message); }
}

export async function initializeWorkspaceAuth(client: Client) {
  await client.batch([
    "CREATE TABLE IF NOT EXISTS arc_login_challenges (nonce TEXT PRIMARY KEY, wallet TEXT NOT NULL, origin TEXT NOT NULL, message TEXT NOT NULL, expires INTEGER NOT NULL)",
    "CREATE INDEX IF NOT EXISTS arc_login_wallet ON arc_login_challenges(wallet, expires)",
    "CREATE TABLE IF NOT EXISTS arc_sessions (hash TEXT PRIMARY KEY, wallet TEXT NOT NULL, expires INTEGER NOT NULL)",
  ], "write");
}

export async function withWorkspace<T>(action: (client: Client) => Promise<T>): Promise<T> {
  const store = await configuredReviewStore();
  try {
    await initializeWorkspaceAuth(store.client);
    return await action(store.client);
  } finally { store.client.close(); }
}

export function accountAddress(value: unknown): Address {
  if (typeof value !== "string" || !isAddress(value, { strict: false }) || /^0x0{40}$/i.test(value)) throw new WorkspaceError("Enter a valid EVM wallet address.");
  return getAddress(value.toLowerCase());
}

export function requestOrigin(request: Request, mutation = true) {
  const origin = new URL(process.env.ARCADIAN_APP_ORIGIN || request.url);
  const loopback = ["localhost", "127.0.0.1", "[::1]"].includes(origin.hostname);
  if (origin.protocol !== "https:" && !(origin.protocol === "http:" && loopback)) throw new WorkspaceError("Workspace sign-in requires HTTPS.", 403);
  if (mutation && request.headers.get("origin") !== origin.origin) throw new WorkspaceError("Open the Arcadian site to change your workspace.", 403);
  return origin;
}

export async function loginChallenge(client: Client, address: Address, origin: URL, chainId: number, now = Date.now()) {
  const nonce = randomBytes(16).toString("hex");
  const expires = now + challengeSeconds * 1000;
  const message = createSiweMessage({
    address, chainId, domain: origin.host, uri: origin.origin, nonce, version: "1",
    statement: "Sign in to Arcadian. This does not authorize payments or transactions.",
    issuedAt: new Date(now), expirationTime: new Date(expires),
  });
  const result = await client.batch([
    { sql: "DELETE FROM arc_login_challenges WHERE expires <= ?", args: [now] },
    { sql: `INSERT INTO arc_login_challenges (nonce,wallet,origin,message,expires)
      SELECT ?,?,?,?,? WHERE (SELECT COUNT(*) FROM arc_login_challenges WHERE wallet = ?) < 8
        AND (SELECT COUNT(*) FROM arc_login_challenges) < 5000`,
      args: [nonce, address, origin.origin, message, expires, address] },
  ], "write");
  if (result[1].rowsAffected !== 1) throw new WorkspaceError("Too many pending challenges. Try again in five minutes.", 429);
  return { nonce, message };
}

export async function completeLogin(client: Client, nonce: string, signature: Hex, origin: URL, now = Date.now()) {
  const { rows } = await client.execute({
    sql: "SELECT wallet, message FROM arc_login_challenges WHERE nonce = ? AND origin = ? AND expires > ?",
    args: [nonce, origin.origin, now],
  });
  const challenge = rows[0];
  if (!challenge || !await verifyMessage({ address: String(challenge.wallet) as Address, message: String(challenge.message), signature }).catch(() => false)) {
    throw new WorkspaceError("The signature or challenge is invalid or expired.", 401);
  }
  const token = randomBytes(32).toString("hex");
  const result = await client.batch([
    { sql: "DELETE FROM arc_sessions WHERE expires <= ?", args: [now] },
    { sql: `INSERT INTO arc_sessions (hash,wallet,expires)
      SELECT ?,wallet,? FROM arc_login_challenges WHERE nonce = ? AND origin = ? AND expires > ? AND message = ?`,
      args: [digest(token), now + sessionSeconds * 1000, nonce, origin.origin, now, challenge.message] },
    { sql: "DELETE FROM arc_login_challenges WHERE nonce = ? AND origin = ? AND message = ?", args: [nonce, origin.origin, challenge.message] },
  ], "write");
  if (result[1].rowsAffected !== 1) throw new WorkspaceError("This challenge has already been used.", 401);
  return { token, wallet: String(challenge.wallet) as Address };
}

export async function currentWallet(client: Client, token: string | undefined, now = Date.now()) {
  if (!token || !/^[a-f0-9]{64}$/.test(token)) return null;
  const { rows } = await client.execute({ sql: "SELECT wallet FROM arc_sessions WHERE hash = ? AND expires > ?", args: [digest(token), now] });
  return rows[0] ? String(rows[0].wallet) as Address : null;
}

export async function signOut(client: Client, token: string | undefined) {
  if (token && /^[a-f0-9]{64}$/.test(token)) await client.execute({ sql: "DELETE FROM arc_sessions WHERE hash = ?", args: [digest(token)] });
}

export async function workspaceBody(request: Request) {
  const text = await request.text();
  if (Buffer.byteLength(text, "utf8") > 12_288) throw new WorkspaceError("Request exceeds 12 KiB.", 413);
  let data: unknown;
  try { data = JSON.parse(text); } catch { throw new WorkspaceError("Provide valid JSON."); }
  if (!data || typeof data !== "object" || Array.isArray(data)) throw new WorkspaceError("Provide a JSON object.");
  return data as Record<string, unknown>;
}
