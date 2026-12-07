import { randomUUID } from "node:crypto";
import type { Client, Row } from "@libsql/client";
import { validateTradeSubject } from "@/agent/policy";
import { accountAddress, WorkspaceError } from "./workspace-auth";

const schema = [
  `CREATE TABLE IF NOT EXISTS arc_teams (id TEXT PRIMARY KEY, name TEXT NOT NULL, created_at TEXT NOT NULL,
    max_notional REAL NOT NULL DEFAULT 100000, required_approvals INTEGER NOT NULL DEFAULT 1, policy_version INTEGER NOT NULL DEFAULT 1)`,
  "CREATE TABLE IF NOT EXISTS arc_team_members (team_id TEXT NOT NULL, wallet TEXT NOT NULL, role TEXT NOT NULL, PRIMARY KEY(team_id,wallet))",
  `CREATE TABLE IF NOT EXISTS arc_team_proposals (id TEXT PRIMARY KEY, team_id TEXT NOT NULL, author TEXT NOT NULL, title TEXT NOT NULL,
    kind TEXT NOT NULL, subject TEXT NOT NULL, rationale TEXT NOT NULL, created_at TEXT NOT NULL, policy_version INTEGER NOT NULL,
    required_approvals INTEGER NOT NULL, state TEXT NOT NULL)`,
  "CREATE TABLE IF NOT EXISTS arc_team_votes (proposal_id TEXT NOT NULL, wallet TEXT NOT NULL, vote TEXT NOT NULL, at TEXT NOT NULL, PRIMARY KEY(proposal_id,wallet))",
  "CREATE TABLE IF NOT EXISTS arc_team_audit (id TEXT PRIMARY KEY, team_id TEXT NOT NULL, wallet TEXT NOT NULL, action TEXT NOT NULL, subject TEXT NOT NULL, at TEXT NOT NULL)",
  `CREATE TABLE IF NOT EXISTS arc_team_templates (id TEXT PRIMARY KEY, team_id TEXT NOT NULL, author TEXT NOT NULL,
    title TEXT NOT NULL, kind TEXT NOT NULL, description TEXT NOT NULL, chain TEXT NOT NULL, published_at TEXT NOT NULL,
    source_proposal TEXT NOT NULL, source_version INTEGER NOT NULL, UNIQUE(team_id,source_proposal))`,
];

export async function initializeTeams(client: Client) { await client.batch(schema, "write"); }

function bounded(value: unknown, min: number, max: number, error: string) {
  if (typeof value !== "string" || value.trim().length < min || value.trim().length > max) throw new WorkspaceError(error);
  return value.trim();
}

function numeric(value: unknown, minimum: number, maximum: number, error: string) {
  if (typeof value !== "number" || !Number.isFinite(value) || value < minimum || value > maximum) throw new WorkspaceError(error);
  return value;
}

function id(value: unknown) {
  if (typeof value !== "string" || !/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value)) throw new WorkspaceError("Choose a valid workspace item.");
  return value;
}

const owner = "EXISTS(SELECT 1 FROM arc_team_members WHERE team_id = ? AND wallet = ? AND role = 'owner')";
const member = "EXISTS(SELECT 1 FROM arc_team_members WHERE team_id = ? AND wallet = ?)";
function audit(team: string, wallet: string, action: string, subject: string, at: string) {
  return { sql: "INSERT INTO arc_team_audit (id,team_id,wallet,action,subject,at) SELECT ?,?,?,?,?,? WHERE changes() = 1",
    args: [randomUUID(), team, wallet, action, subject, at] };
}

export async function listTeams(client: Client, wallet: string) {
  const { rows } = await client.execute({ sql: `SELECT t.*,m.role FROM arc_teams t JOIN arc_team_members m ON t.id=m.team_id
    WHERE m.wallet=? ORDER BY t.created_at DESC LIMIT 100`, args: [wallet] });
  return rows;
}

export async function teamDetail(client: Client, wallet: string, input: unknown) {
  const team = id(input);
  const [access, members, proposals, votes, log, templates] = await client.batch([
    { sql: "SELECT t.*,m.role FROM arc_teams t JOIN arc_team_members m ON t.id=m.team_id WHERE t.id=? AND m.wallet=?", args: [team,wallet] },
    { sql: "SELECT wallet,role FROM arc_team_members WHERE team_id=? ORDER BY role,wallet", args: [team] },
    { sql: "SELECT * FROM arc_team_proposals WHERE team_id=? ORDER BY created_at DESC LIMIT 50", args: [team] },
    { sql: `SELECT v.* FROM arc_team_votes v JOIN arc_team_proposals p ON p.id=v.proposal_id
      WHERE p.team_id=? AND p.id IN (SELECT id FROM arc_team_proposals WHERE team_id=? ORDER BY created_at DESC LIMIT 50)`, args: [team,team] },
    { sql: "SELECT wallet,action,subject,at FROM arc_team_audit WHERE team_id=? ORDER BY at DESC LIMIT 50", args: [team] },
    { sql: "SELECT * FROM arc_team_templates WHERE team_id=? ORDER BY published_at DESC LIMIT 50", args: [team] },
  ], "read");
  if (!access.rows[0]) throw new WorkspaceError("Team access is required.", 404);
  return { team: access.rows[0], members: members.rows, proposals: proposals.rows.map(p => ({
    id: String(p.id), title: String(p.title), kind: String(p.kind), author: String(p.author), state: String(p.state),
    rationale: String(p.rationale), created_at: String(p.created_at), policy_version: Number(p.policy_version),
    required_approvals: Number(p.required_approvals), subject: validateTradeSubject(JSON.parse(String(p.subject))),
    votes: votes.rows.filter(v => v.proposal_id === p.id),
  })), audit: log.rows, templates: templates.rows };
}

export async function teamActions(client: Client, wallet: string, data: Record<string, unknown>) {
  const at = new Date().toISOString();
  if (data.action === "create") {
    const team = randomUUID();
    const name = bounded(data.name, 2, 60, "Team name must be 2 to 60 characters.");
    const changes = await client.batch([
      { sql: `INSERT INTO arc_teams (id,name,created_at) SELECT ?,?,?
        WHERE (SELECT COUNT(*) FROM arc_team_members WHERE wallet=? AND role='owner') < 10`, args: [team,name,at,wallet] },
      { sql: "INSERT INTO arc_team_members (team_id,wallet,role) SELECT ?,?,'owner' WHERE changes() = 1", args: [team,wallet] },
      audit(team,wallet,"team_created",team,at),
    ], "write");
    if (!changes[0].rowsAffected) throw new WorkspaceError("You can own up to 10 teams.", 409);
    return { id: team };
  }
  const team = id(data.team);
  const changeId = randomUUID();
  let commands: Array<{ sql: string; args: (string | number)[] }>;
  if (data.action === "member") {
    const address = accountAddress(data.wallet);
    if (address === wallet) throw new WorkspaceError("Team ownership cannot be edited here.");
    const role = data.role;
    if (role !== "analyst" && role !== "approver" && role !== "remove") throw new WorkspaceError("Select an analyst, approver or removal.");
    const statement = role === "remove"
      ? { sql: `DELETE FROM arc_team_members WHERE team_id=? AND wallet=? AND role!='owner' AND ${owner}`, args: [team,address,team,wallet] }
      : { sql: `INSERT INTO arc_team_members (team_id,wallet,role) SELECT ?,?,? WHERE ${owner}
          AND ((SELECT COUNT(*) FROM arc_team_members WHERE team_id=?) < 30 OR EXISTS(SELECT 1 FROM arc_team_members WHERE team_id=? AND wallet=?))
          ON CONFLICT(team_id,wallet) DO UPDATE SET role=excluded.role WHERE arc_team_members.role!='owner'`,
        args: [team,address,role,team,wallet,team,team,address] };
    commands = [statement, audit(team,wallet,"member_" + role,address,at)];
  } else if (data.action === "policy") {
    const ceiling = numeric(data.maxNotional, 100, 100_000_000, "Policy ceiling must be 100 to 100 million USD.");
    const approvals = numeric(data.requiredApprovals, 1, 5, "Choose 1 to 5 required approvals.");
    if (!Number.isInteger(approvals)) throw new WorkspaceError("Choose a whole number of approvals.");
    commands = [{ sql: `UPDATE arc_teams SET max_notional=?, required_approvals=?, policy_version=policy_version+1 WHERE id=? AND ${owner}`,
      args: [ceiling,approvals,team,team,wallet] }, audit(team,wallet,"policy_updated",team,at),
      { sql: "UPDATE arc_team_proposals SET state='superseded' WHERE changes()=1 AND team_id=? AND state='pending' AND policy_version<(SELECT policy_version FROM arc_teams WHERE id=?)", args: [team,team] }];
  } else if (data.action === "propose") {
    const title = bounded(data.title, 3, 90, "Proposal title must be 3 to 90 characters.");
    const rationale = bounded(data.rationale, 10, 2000, "Describe the decision in 10 to 2000 characters.");
    if (data.kind !== "treasury" && data.kind !== "listing" && data.kind !== "risk") throw new WorkspaceError("Choose treasury, listing or risk.");
    let subject;
    try { subject = validateTradeSubject(data.subject); }
    catch (error) { throw new WorkspaceError((error as Error).message); }
    commands = [{ sql: `INSERT INTO arc_team_proposals SELECT ?,id,?,?,?,?,?,?,policy_version,required_approvals,'pending' FROM arc_teams
      WHERE id=? AND max_notional>=? AND ${member} AND (SELECT COUNT(*) FROM arc_team_proposals WHERE team_id=? AND state='pending') < 50`,
      args: [changeId,wallet,title,data.kind,JSON.stringify(subject),rationale,at,team,subject.notionalUsd,team,wallet,team] },
      audit(team,wallet,"proposal_created",changeId,at)];
  } else if (data.action === "vote") {
    const proposal = id(data.proposal);
    const vote = data.vote;
    if (vote !== "approve" && vote !== "reject") throw new WorkspaceError("Choose approve or reject.");
    commands = [
      { sql: `INSERT INTO arc_team_votes SELECT p.id,?,?,? FROM arc_team_proposals p
          JOIN arc_team_members m ON m.team_id=p.team_id AND m.wallet=? AND m.role IN ('owner','approver')
          WHERE p.id=? AND p.team_id=? AND p.state='pending' AND p.author!=? AND p.policy_version=(SELECT policy_version FROM arc_teams WHERE id=p.team_id)
          ON CONFLICT DO NOTHING`, args: [wallet,vote,at,wallet,proposal,team,wallet] },
      audit(team,wallet,"proposal_" + vote,proposal,at),
      { sql: `UPDATE arc_team_proposals SET state=CASE WHEN ?='reject' THEN 'rejected'
          WHEN (SELECT COUNT(*) FROM arc_team_votes v JOIN arc_team_members m ON m.team_id=arc_team_proposals.team_id AND m.wallet=v.wallet AND m.role IN ('owner','approver') WHERE v.proposal_id=? AND v.vote='approve')>=required_approvals THEN 'approved' ELSE state END
          WHERE changes()=1 AND id=? AND team_id=? AND state='pending'`, args: [vote,proposal,proposal,team] },
    ];
  } else if (data.action === "publish") {
    const proposal = id(data.proposal);
    const title = bounded(data.title, 3, 90, "Template title must be 3 to 90 characters.");
    const description = bounded(data.description, 10, 1000, "Describe the reusable workflow in 10 to 1000 characters.");
    commands = [{ sql: `INSERT INTO arc_team_templates
      SELECT ?,p.team_id,?,?,p.kind,?,json_extract(p.subject,'$.chain'),?,p.id,p.policy_version
      FROM arc_team_proposals p WHERE p.id=? AND p.team_id=? AND p.state='approved' AND p.policy_version=(SELECT policy_version FROM arc_teams WHERE id=p.team_id) AND ${owner} ON CONFLICT DO NOTHING`,
      args: [changeId,wallet,title,description,at,proposal,team,team,wallet] }, audit(team,wallet,"template_published",changeId,at)];
  } else throw new WorkspaceError("Choose a workspace action.");

  const result = await client.batch(commands, "write");
  if (!result[0].rowsAffected) throw new WorkspaceError("Action refused. Check your team role, policy limits and the item’s current state.", 409);
  return { id: changeId };
}

export async function marketplace(client: Client, wallet: string): Promise<Row[]> {
  const { rows } = await client.execute({ sql: `SELECT x.id,x.title,x.kind,x.description,x.chain,x.published_at,x.source_version,t.name AS publisher
    FROM arc_team_templates x JOIN arc_teams t ON x.team_id=t.id
    JOIN arc_team_members m ON m.team_id=t.id AND m.wallet=? ORDER BY x.published_at DESC LIMIT 100`, args: [wallet] });
  return rows;
}

export async function marketplaceTemplate(client: Client, wallet: string, input: unknown) {
  const template = id(input);
  const { rows } = await client.execute({ sql: "SELECT x.*,t.name AS publisher FROM arc_team_templates x JOIN arc_teams t ON t.id=x.team_id JOIN arc_team_members m ON m.team_id=t.id AND m.wallet=? WHERE x.id=?", args: [wallet,template] });
  if (!rows[0]) throw new WorkspaceError("Template is unavailable to this account.", 404);
  return rows[0];
}
