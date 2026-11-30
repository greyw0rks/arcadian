import { mkdir, open, readFile } from "node:fs/promises";
import { dirname } from "node:path";
import { pathToFileURL } from "node:url";
import { parseArgs } from "node:util";

const intent = "LIQUIDITY_DEPTH_VERIFY_GENERAL";
const field = "liquidity_usd";
const maximumExposureAtomic = 260_000;
const origin = "https://backend.telegraphprotocol.com";
const nodeOrigin = "https://devnode.telegraphprotocol.com";
const hexHash = /^0x[0-9a-f]{64}$/i;
const chains = new Set(["ethereum", "base", "arbitrum", "optimism", "polygon"]);
const sameAddress = (a, b) => typeof a === "string" && typeof b === "string" && a.toLowerCase() === b.toLowerCase();
const validMiner = value => (typeof value === "string" && value.trim().length > 0) || Number.isSafeInteger(value);
const validAmount = value => (typeof value === "string" && /^\d+$/.test(value)) || Number.isSafeInteger(value);

function matchesPool(pool, params) {
  return sameAddress(pool?.pool ?? pool?.address, params.pool) && typeof pool?.chain === "string" &&
    pool.chain.toLowerCase() === params.chain;
}

async function readReserveProof(reply, fetchImpl) {
  const result = reply?.result;
  const miner = reply?.receipt?.miner;
  if (result?.fulfillment != null || typeof result?.signal_hash !== "string" || !hexHash.test(result.signal_hash) ||
      typeof miner !== "string" || !/^\d+$/.test(miner)) return null;
  try {
    const [signal, registration] = await Promise.all([
      "/engine/v1/signal/" + result.signal_hash, "/api/miners/" + miner,
    ].map(async path => {
      const response = await fetchImpl(nodeOrigin + path, { redirect: "error", signal: AbortSignal.timeout(10_000) });
      return response.ok ? response.json() : null;
    }));
    return { signal, registration };
  } catch {
    return null;
  }
}

function verifiedReserveSource(reply, params, proof, payments, now) {
  const result = reply.result;
  const receipt = reply.receipt;
  const recorded = proof?.signal;
  const payload = recorded?.payload;
  const miner = proof?.registration?.miner;
  const request = "[intent] " + intent + " → " + JSON.stringify({ chain: params.chain, pool: params.pool });
  const raw = payload?.response;
  const observedAge = typeof raw?.checked_at === "string" ? now - Date.parse(raw.checked_at) : NaN;
  if (!receipt || receipt.rail !== "escrow" || receipt.settlement !== "epoch" || receipt.chain !== "telegraph" ||
      typeof receipt.payer !== "string" || !/^0x[0-9a-f]{40}$/i.test(receipt.payer) ||
      !Number.isSafeInteger(receipt.epoch_id) || receipt.epoch_id < 1 || receipt.intent !== intent ||
      !Number.isSafeInteger(receipt.timestamp) || Math.abs(now - receipt.timestamp * 1000) > 300_000 ||
      recorded?.verification?.verified !== true || recorded.signal_hash !== result.signal_hash ||
      recorded.signal?.signal_hash !== result.signal_hash || payload?.request !== request ||
      payload.intent_id !== intent || recorded.signal?.intent_id !== intent ||
      String(payload.subnet_id) !== String(result.miner_id) || String(recorded.signal?.subnet_id) !== String(result.miner_id) ||
      !sameAddress(payload.wallet_address, receipt.payer) || !sameAddress(recorded.signal?.wallet_address, receipt.payer) ||
      typeof miner?.slug !== "string" || !miner.slug || miner.slug !== payload.miner_slug || miner.slug !== recorded.signal?.miner_slug ||
      String(miner.registration_id) !== receipt.miner || !Array.isArray(miner.supported_intents) || !miner.supported_intents.includes(intent) ||
      !Number.isFinite(observedAge) || observedAge < -60_000 || observedAge > 300_000 ||
      !Array.isArray(raw?.pools) || !raw.pools.some(pool => matchesPool(pool, params) && pool.liquidity_usd === result.result?.[field])) return false;
  return payments.some(payment => payment.intent === intent && payment.miner === miner.slug &&
    payment.receipt_hash === receipt.receipt_hash && String(payment.amount_uusdc) === receipt.amount_uusdc);
}

export function screenPool(reply, params, minimumReserveUsd, now = Date.now(), proof = null) {
  const result = reply?.result;
  const fulfillment = result?.fulfillment;
  const source = fulfillment?.provenance?.[field];
  const paymentRows = fulfillment?.payments ?? result?.payments;
  const payments = Array.isArray(paymentRows) ? paymentRows : [];
  const validPayments = payments.filter(payment => typeof payment?.receipt_hash === "string" && hexHash.test(payment.receipt_hash) &&
    validMiner(payment.miner) && typeof payment.intent === "string" && payment.intent.length > 0 &&
    validAmount(payment.amount_uusdc) && Number(payment.amount_uusdc) > 0);
  const receiptIds = new Set(validPayments.map(payment => payment.receipt_hash.toLowerCase()));
  const amount = validPayments.reduce((sum, payment) => sum + Number(payment.amount_uusdc), 0);
  const accountingValid = payments.length > 0 && receiptIds.size === payments.length &&
    Number.isSafeInteger(amount) && amount <= maximumExposureAtomic;
  const reportedCostUsdc = accountingValid ? amount / 1_000_000 : null;
  const review = reason => ({ decision: "REVIEW", reason, poolReserveUsd: null, reportedCostUsdc });
  if (result?.intent !== intent || result?.result_shape !== "intent" || result?.field_status?.[field] !== "ok" ||
      (fulfillment != null && fulfillment.status !== "complete")) return review("Telegraph did not return a complete typed reserve measurement.");
  if (!matchesPool(result.input, params)) {
    return review("The returned input does not match the requested pool and chain.");
  }
  const age = typeof result.timestamp === "string" ? now - Date.parse(result.timestamp) : NaN;
  if (!Number.isFinite(age) || age < -60_000 || age > 300_000) return review("The Engine response is outside the five-minute screening window.");
  const sourceVerified = accountingValid && (fulfillment == null
    ? verifiedReserveSource(reply, params, proof, validPayments, now)
    : source?.intent === intent && validMiner(source.miner) &&
      validPayments.some(payment => String(payment.miner) === String(source.miner) && payment.intent === intent));
  if (!sourceVerified) {
    return review("The reserve field could not be linked to a reported paid delivery within the request ceiling.");
  }
  const poolReserveUsd = result.result?.[field];
  if (typeof poolReserveUsd !== "number" || !Number.isFinite(poolReserveUsd) || poolReserveUsd < 1 || poolReserveUsd > 1e12) {
    return review("The reported reserve is outside the canonical numeric range.");
  }
  return poolReserveUsd < minimumReserveUsd
    ? { decision: "SKIP_POOL", reason: "Telegraph reported pool reserves below the operator's minimum.", poolReserveUsd, reportedCostUsdc }
    : { decision: "READY_FOR_SIMULATION", reason: "Reported reserve cleared the minimum. Simulate the trade to check execution.", poolReserveUsd, reportedCostUsdc };
}

export async function main(argv = process.argv.slice(2), fetchImpl = fetch, env = process.env) {
  const { values } = parseArgs({ args: argv, options: {
    pool: { type: "string" }, chain: { type: "string" }, "minimum-reserve-usd": { type: "string" },
    purchase: { type: "boolean" }, out: { type: "string" }, replay: { type: "string" },
  } });
  if (values.replay) {
    if (Object.keys(values).length !== 1) throw new Error("Use --replay by itself with a recorded evidence file.");
    const records = (await readFile(values.replay, "utf8")).trim().split("\n").map(line => JSON.parse(line));
    const [plan, report] = records;
    if (plan?.status !== "started" || report?.status !== "response" || report.httpStatus !== 200 ||
        plan.request?.intent !== intent || !Number.isFinite(plan.minimumReserveUsd) || !Number.isFinite(report.elapsedMs)) {
      throw new Error("A completed pool purchase record is needed for replay.");
    }
    const observedAt = report.receivedAt ?? new Date(Date.parse(plan.startedAt) + report.elapsedMs).toISOString();
    const proof = report.proof ?? await readReserveProof(report.response, fetchImpl);
    const result = screenPool(report.response, plan.request.params, plan.minimumReserveUsd, Date.parse(observedAt), proof);
    console.log(JSON.stringify({ status: "replay", purchaseSent: false, observedAt, request: plan.request,
      baseline: plan.baseline, minimumReserveUsd: plan.minimumReserveUsd, originalDecision: report.result.decision,
      elapsedMs: report.elapsedMs, result }, null, 2));
    return result.decision;
  }
  const pool = values.pool?.toLowerCase();
  const chain = values.chain?.toLowerCase();
  const threshold = values["minimum-reserve-usd"] ?? "";
  const minimumReserveUsd = Number(threshold);
  if (!/^0x[0-9a-f]{40}$/.test(pool) || /^0x0{40}$/.test(pool) || !chains.has(chain) ||
      !/^\d+(?:\.\d{1,2})?$/.test(threshold) || minimumReserveUsd < 1 || minimumReserveUsd > 1e12) {
    throw new Error("Supply --pool <EVM pool address>, --chain <ethereum|base|arbitrum|optimism|polygon> and --minimum-reserve-usd <1–1000000000000>.");
  }
  const request = { intent, params: { pool, chain }, paymentMethod: "escrow" };
  const baseline = { decision: "REVIEW", reason: "No reserve measurement has been purchased for this screening request." };
  const plan = { request, minimumReserveUsd, maximumExposureUsdc: maximumExposureAtomic / 1_000_000,
    paymentNetwork: "Ethereum Sepolia test USDC escrow", baseline };
  if (!values.purchase) {
    console.log(JSON.stringify({ ...plan, status: "preview" }, null, 2));
    return;
  }
  const apiKey = (env.TELEGRAPH_API_KEY ?? env.ANJOMAN_API_KEY)?.trim();
  if (!apiKey || !/^(anjoman_|tgk_)\S+$/.test(apiKey)) throw new Error("Set TELEGRAPH_API_KEY in the environment before purchasing.");
  if (!values.out) throw new Error("Set --out to a new evidence path before purchasing.");
  await mkdir(dirname(values.out), { recursive: true });
  const evidence = await open(values.out, "wx", 0o600);
  try {
    await evidence.writeFile(JSON.stringify({ ...plan, status: "started", startedAt: new Date().toISOString() }) + "\n");
    await evidence.sync();
    const startedAt = Date.now();
    let response;
    try {
      response = await fetchImpl(origin + "/engine/ask", {
        method: "POST", redirect: "error", signal: AbortSignal.timeout(100_000),
        headers: { authorization: "Bearer " + apiKey, "content-type": "application/json", accept: "application/json", "user-agent": "Arcadian/1.0" },
        body: JSON.stringify(request),
      });
    } catch {
      throw new Error("Anjoman's response was not received. Check account accounting before another purchase.");
    }
    const receivedAt = Date.now();
    const elapsedMs = receivedAt - startedAt;
    const raw = await response.text();
    let reply = null;
    try { reply = JSON.parse(raw); } catch { /* Keep the HTTP evidence even when the response is not JSON. */ }
    const proof = response.ok ? await readReserveProof(reply, fetchImpl) : null;
    const result = response.ok ? screenPool(reply, request.params, minimumReserveUsd, receivedAt, proof)
      : { ...baseline, reason: `Anjoman returned HTTP ${response.status}. Check account accounting before another purchase.` };
    const report = { status: "response", httpStatus: response.status, receivedAt: new Date(receivedAt).toISOString(), elapsedMs, result };
    const record = JSON.stringify({ ...report, response: reply ?? raw.slice(0, 1000), proof });
    await evidence.appendFile(record.replaceAll(apiKey, "[redacted]") + "\n");
    await evidence.sync();
    console.log(JSON.stringify({ ...plan, ...report, evidence: values.out }, null, 2));
    return result.decision;
  } finally {
    await evidence.close();
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    if (await main() === "REVIEW") process.exitCode = 2;
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
