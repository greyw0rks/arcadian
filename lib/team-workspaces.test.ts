import assert from "node:assert/strict";
import { test } from "node:test";
import { createClient } from "@libsql/client";
import { generatePrivateKey, privateKeyToAccount } from "viem/accounts";
import { BASE_WETH } from "./simulation-tokens";
import { initializeTeams, listTeams, marketplace, teamActions, teamDetail } from "./team-workspaces";
import { completeLogin, currentWallet, initializeWorkspaceAuth, loginChallenge, requestOrigin, signOut } from "./workspace-auth";

test("one-time SIWE binds origin and wallet, then revokes the opaque session", async () => {
  const client = createClient({ url: ":memory:" });
  try {
    await initializeWorkspaceAuth(client);
    const owner = privateKeyToAccount(generatePrivateKey());
    const other = privateKeyToAccount(generatePrivateKey());
    const origin = new URL("https://arcadian.example");
    const challenge = await loginChallenge(client, owner.address, origin, 8453);
    await assert.rejects(completeLogin(client, challenge.nonce, await other.signMessage(challenge), origin), /invalid/);
    const signature = await owner.signMessage(challenge);
    await assert.rejects(completeLogin(client, challenge.nonce, signature, new URL("https://other.example")), /invalid/);
    const attempts = await Promise.allSettled([completeLogin(client, challenge.nonce, signature, origin), completeLogin(client, challenge.nonce, signature, origin)]);
    const fulfilled = attempts.filter(result => result.status === "fulfilled");
    assert.equal(fulfilled.length, 1);
    const token = fulfilled[0].value.token;
    assert.equal(await currentWallet(client, token), owner.address);
    await signOut(client, token);
    assert.equal(await currentWallet(client, token), null);
    assert.throws(() => requestOrigin(new Request(origin, { headers: { Origin: "https://other.example" } })), /Arcadian site/);
  } finally { client.close(); }
});

test("roles isolate teams, approval votes are independent and publication is team-scoped", async () => {
  const client = createClient({ url: ":memory:" });
  try {
    await initializeTeams(client);
    const [owner, analyst, approver, outsider] = Array.from({ length: 4 }, () => privateKeyToAccount(generatePrivateKey()).address);
    const team = (await teamActions(client, owner, { action: "create", name: "Treasury board" })).id;
    assert.equal((await listTeams(client, outsider)).length, 0);
    await assert.rejects(teamDetail(client, outsider, team), /Team access/);
    await teamActions(client, owner, { action: "member", team, wallet: analyst, role: "analyst" });
    await teamActions(client, owner, { action: "member", team, wallet: approver, role: "approver" });
    await teamActions(client, owner, { action: "policy", team, maxNotional: 5000, requiredApprovals: 2 });
    const draft = { action: "propose", team, title: "Add wrapped ether", rationale: "Evaluate the Treasury exposure.", kind: "treasury",
      subject: { chain: "Base", tokenAddress: BASE_WETH, notionalUsd: 4000 } };
    await assert.rejects(teamActions(client, analyst, { ...draft, subject: { ...draft.subject, notionalUsd: 5001 } }), /refused/);
    const proposal = (await teamActions(client, analyst, draft)).id;
    const vote = { action: "vote", team, proposal, vote: "approve" };
    await assert.rejects(teamActions(client, analyst, vote), /refused/);
    await teamActions(client, approver, vote);
    await assert.rejects(teamActions(client, approver, vote), /refused/);
    const publication = { action: "publish", team, proposal, title: "Treasury checklist", description: "Review a position using pinned trade evidence." };
    await assert.rejects(teamActions(client, owner, publication), /refused/);
    await teamActions(client, owner, vote);
    assert.equal((await teamDetail(client, analyst, team)).proposals[0].state, "approved");
    await teamActions(client, owner, publication);
    assert.equal((await marketplace(client, analyst)).length, 1);
    assert.equal((await marketplace(client, outsider)).length, 0);
    const audit = (await teamDetail(client, analyst, team)).audit;
    assert.ok(audit.some(row => row.action === "template_published"));
    await teamActions(client, owner, { action: "member", team, wallet: analyst, role: "remove" });
    await assert.rejects(teamDetail(client, analyst, team), /Team access/);
  } finally { client.close(); }
});
