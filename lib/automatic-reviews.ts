import { randomUUID } from "node:crypto";
import type { Client } from "@libsql/client";
import { deskReadiness } from "@/agent/readiness";
import { startReview } from "@/agent/reviews";
import { configuredReviewStore, ReviewStoreError } from "@/agent/store";
import { validateTradeSubject } from "@/agent/policy";
import { usdcToAtomic } from "@/agent/x402";
import { inspectPaymentChallenge } from "@/agent/payment-readiness";

export async function initializeAutomation(client: Client) {
  await client.batch([
    `CREATE TABLE IF NOT EXISTS arc_auto_rules (
      rule_id TEXT PRIMARY KEY, subject TEXT NOT NULL, maximum_atomic TEXT NOT NULL, enabled_at TEXT NOT NULL
    )`,
    `CREATE TABLE IF NOT EXISTS arc_auto_jobs (
      id TEXT PRIMARY KEY, rule_id TEXT NOT NULL, observed_at INTEGER NOT NULL, subject TEXT NOT NULL,
      maximum_atomic TEXT NOT NULL, state TEXT NOT NULL, created_at TEXT NOT NULL, updated_at TEXT NOT NULL, detail TEXT,
      UNIQUE(rule_id, observed_at)
    )`,
  ], "write");
}

export function automationPolicy(value: unknown) {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error("Provide an explicit review policy.");
  const { subject, maximumSpendUsdc } = value as Record<string, unknown>;
  const maximum = usdcToAtomic(typeof maximumSpendUsdc === "string" ? maximumSpendUsdc : "");
  if (maximum > 250_000n) throw new Error("Automated reviews must be capped at 0.25 USDC or less.");
  return { subject: validateTradeSubject(subject), maximumAtomic: maximum.toString() };
}

export async function readAutomation(client: Client) {
  const [rules, jobs] = await client.batch([
    "SELECT rule_id,subject,maximum_atomic,enabled_at FROM arc_auto_rules ORDER BY enabled_at DESC",
    "SELECT id,rule_id,observed_at,state,detail,updated_at FROM arc_auto_jobs ORDER BY created_at DESC LIMIT 50",
  ], "read");
  return { enabled: process.env.ARCADIAN_AUTOMATED_PURCHASES === "testnet", rules: rules.rows, jobs: jobs.rows };
}

export async function setAutomation(client: Client, ruleId: string, policy: ReturnType<typeof automationPolicy> | null) {
  if (!policy) return client.execute({ sql: "DELETE FROM arc_auto_rules WHERE rule_id=?", args: [ruleId] });
  const now = new Date().toISOString();
  return client.execute({ sql: `INSERT INTO arc_auto_rules SELECT id,?,?,? FROM arcadian_tvl_rules WHERE id=?
    ON CONFLICT(rule_id) DO UPDATE SET subject=excluded.subject,maximum_atomic=excluded.maximum_atomic,enabled_at=excluded.enabled_at`,
    args: [JSON.stringify(policy.subject),policy.maximumAtomic,now,ruleId] });
}

export async function queueAlert(client: Client, now: Date) {
  const at = now.toISOString();
  const cutoff = new Date(now.getTime() - 3 * 86_400_000).toISOString();
  const id = randomUUID();
  return client.execute({
    sql: `INSERT INTO arc_auto_jobs
      SELECT ?,a.rule_id,a.observed_at,r.subject,r.maximum_atomic,'queued',?,?,NULL
      FROM arcadian_tvl_alerts a JOIN arc_auto_rules r ON a.rule_id=r.rule_id
      JOIN arcadian_tvl_rules m ON m.id=a.rule_id AND m.below=1
      LEFT JOIN arc_auto_jobs j ON j.rule_id=a.rule_id AND j.observed_at=a.observed_at
      WHERE a.reported_at>=r.enabled_at AND a.reported_at>=? AND j.id IS NULL
      ORDER BY a.reported_at LIMIT 1 ON CONFLICT DO NOTHING`,
    args: [id,at,at,cutoff],
  });
}

export async function claimAlert(client: Client, now: Date) {
  const cutoff = new Date(now.getTime() - 3 * 86_400_000).toISOString();
  const { rows } = await client.execute({
    sql: `UPDATE arc_auto_jobs SET state='claimed',updated_at=?
      WHERE id=(SELECT j.id FROM arc_auto_jobs j JOIN arc_auto_rules r ON j.rule_id=r.rule_id
        JOIN arcadian_tvl_rules m ON m.id=j.rule_id AND m.below=1
        WHERE j.state='queued' AND j.created_at>=? AND j.created_at>=r.enabled_at
          AND r.subject=j.subject AND r.maximum_atomic=j.maximum_atomic
        ORDER BY j.created_at LIMIT 1)
      AND NOT EXISTS (SELECT 1 FROM arc_auto_jobs WHERE state IN ('claimed','recovery_required'))
      RETURNING id,subject,maximum_atomic`,
    args: [now.toISOString(),cutoff],
  });
  return rows[0] ?? null;
}

async function reconcileCompletedJobs(client: Client) {
  const store = await configuredReviewStore();
  try {
    await store.initialize();
    // A job becomes reusable capacity only after its original review has a
    // signed ledger and no remaining authorizations. The job UUID is never reused.
    await client.execute({
      sql: "UPDATE arc_auto_jobs SET state='complete',detail='Reviewed and reconciled',updated_at=? WHERE state IN ('claimed','recovery_required') AND EXISTS (SELECT 1 FROM arcadian_reviews r WHERE r.id=arc_auto_jobs.id AND r.signed IS NOT NULL) AND NOT EXISTS (SELECT 1 FROM arcadian_wallet_locks w WHERE w.review_id=arc_auto_jobs.id)",
      args: [new Date().toISOString()],
    });
  } finally { store.client.close(); }
}

export async function runAutomaticReviews(client: Client, now = new Date()) {
  if (process.env.ARCADIAN_AUTOMATED_PURCHASES !== "testnet") return { state: "disabled" };
  const ready = deskReadiness();
  if (!ready.configured || !ready.signer || !ready.gateway || !ready.net.testnet) return { state: "setup_required" };
  await initializeAutomation(client);
  await reconcileCompletedJobs(client);
  await queueAlert(client, now);
  const queued = await client.execute({ sql: "SELECT id FROM arc_auto_jobs WHERE state='queued' LIMIT 1", args: [] });
  if (!queued.rows[0]) return { state: "idle" };
  let dailyLimit;
  try {
    const global = usdcToAtomic(process.env.DESK_DAILY_LIMIT_USDC ?? "1");
    const automated = usdcToAtomic(process.env.ARCADIAN_AUTO_DAILY_USDC ?? "0.25");
    dailyLimit = automated < global ? automated : global;
    const response = await fetch(ready.gateway + "/v1/ask", { method: "POST", redirect: "error", signal: AbortSignal.timeout(8000),
      headers: { "content-type": "application/json" }, body: JSON.stringify({ query: "What is the TVL of Aave on Base?" }) });
    const challenge = inspectPaymentChallenge(response.status, response.headers.get("PAYMENT-REQUIRED"), ready.net);
    if (!challenge.available) return { state: "unsupported_payment_rail" };
  } catch { return { state: "preflight_failed" }; }
  const { signer, net, gateway } = ready;
  return performQueuedReview(client, async (id, subject, maximumSpendAtomic) => {
    const store = await configuredReviewStore();
    try {
      const review = await startReview(store, { id, subject, maximumSpendAtomic, dailyLimitAtomic: dailyLimit }, { signer, net, gateway });
      return {
        state: review.reconciliationRequired || !review.signed ? "recovery_required" : "complete",
        detail: review.signed?.memo.verdict ?? "Review journal retained",
      };
    } finally { store.client.close(); }
  });
}

export async function performQueuedReview(client: Client, execute: (
  id: string, subject: ReturnType<typeof validateTradeSubject>, cap: bigint,
) => Promise<{ state: "complete" | "recovery_required"; detail: string }>) {
  const job = await claimAlert(client, new Date());
  if (!job) return { state: "idle_or_recovery_required" };
  const id = String(job.id);
  const finish = async (state: string, detail: string) => client.execute({
    sql: "UPDATE arc_auto_jobs SET state=?,detail=?,updated_at=? WHERE id=? AND state='claimed'",
    args: [state,detail,new Date().toISOString(),id],
  });
  let state: string;
  let detail: string;
  try {
    ({ state, detail } = await execute(id, validateTradeSubject(JSON.parse(String(job.subject))), BigInt(String(job.maximum_atomic))));
  } catch (error) {
    state = error instanceof ReviewStoreError ? "refused" : "recovery_required";
    detail = state === "refused" ? "The review journal refused this attempt; see the configured wallet limits." : "Inspect the journal before starting another review.";
  }
  await finish(state, detail);
  return { state, id };
}
