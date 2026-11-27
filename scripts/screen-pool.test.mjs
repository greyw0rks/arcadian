import assert from "node:assert/strict";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { main, screenPool } from "./screen-pool.mjs";

const params = { pool: "0x8ad599c3a0ff1de082011efddc58f1908eb6e6d8", chain: "ethereum" };
const intent = "LIQUIDITY_DEPTH_VERIFY_GENERAL";
function reply() {
  return { result: {
    intent, input: { ...params }, result_shape: "intent", field_status: { liquidity_usd: "ok" },
    result: { liquidity_usd: 500_000 }, timestamp: new Date().toISOString(),
    fulfillment: { status: "complete", provenance: { liquidity_usd: { intent, miner: "miner-1" } },
      payments: [{ intent, miner: "miner-1", amount_uusdc: 10_000, receipt_hash: "0x" + "a".repeat(64) }] },
  } };
}

test("a typed, paid reserve measurement informs only the pool screening decision", () => {
  assert.equal(screenPool(reply(), params, 1_000_000).decision, "SKIP_POOL");
  const result = screenPool(reply(), params, 500_000);
  assert.equal(result.decision, "READY_FOR_SIMULATION");
  assert.equal(result.reportedCostUsdc, 0.01);
});

test("wrong-subject, stale, partial, duplicate or unbound evidence keeps the pool in review", () => {
  for (const change of [
    result => { result.input.chain = "base"; },
    result => { result.timestamp = "2026-01-01T00:00:00Z"; },
    result => { result.fulfillment.status = "partial"; },
    result => { result.fulfillment.payments.push(result.fulfillment.payments[0]); },
    result => { result.fulfillment.payments[0].miner = "unrelated"; },
    result => { result.fulfillment.payments[0].amount_uusdc = 260_001; },
  ]) {
    const data = reply();
    change(data.result);
    assert.equal(screenPool(data, params, 500_000).decision, "REVIEW");
  }
});

test("an escrow fallback requires the raw signal, serving registration and paid receipt to agree", () => {
  const data = reply();
  const payer = "0x" + "9".repeat(40);
  const signalHash = "0x" + "b".repeat(64);
  data.result.miner_id = "9";
  data.result.signal_hash = signalHash;
  data.result.payments = data.result.fulfillment.payments;
  delete data.result.fulfillment;
  const payment = data.result.payments[0];
  const timestamp = Date.parse(data.result.timestamp);
  data.receipt = { intent, payer, miner: "12", receipt_hash: payment.receipt_hash, amount_uusdc: "10000",
    timestamp: Math.floor(timestamp / 1000), rail: "escrow", chain: "telegraph", settlement: "epoch", epoch_id: 64 };
  const identity = { wallet_address: payer, miner_slug: payment.miner, subnet_id: "9", intent_id: intent };
  const proof = { signal: { signal_hash: signalHash, signal: { ...identity, signal_hash: signalHash },
    verification: { verified: true }, payload: { ...identity,
      request: "[intent] " + intent + " → " + JSON.stringify({ chain: params.chain, pool: params.pool }),
      response: { checked_at: data.result.timestamp, pools: [{ address: params.pool, chain: params.chain, liquidity_usd: 500_000 }] },
    } }, registration: { miner: { slug: payment.miner, registration_id: 12, supported_intents: [intent] } } };
  assert.equal(screenPool(data, params, 500_000, timestamp, proof).decision, "READY_FOR_SIMULATION");
  assert.equal(screenPool(data, params, 500_000, timestamp).decision, "REVIEW");
  proof.signal.payload.response.pools[0].chain = "base";
  assert.equal(screenPool(data, params, 500_000, timestamp, proof).decision, "REVIEW");
});

test("a paid attempt uses the official endpoint once and writes the request before calling it", async () => {
  const temp = await mkdtemp(join(tmpdir(), "arcadian-screen-pool-"));
  const path = join(temp, "evidence.jsonl");
  const args = ["--pool", params.pool, "--chain", params.chain, "--minimum-reserve-usd", "500000", "--purchase", "--out", path];
  let requests = 0;
  const fetchImpl = async (url, init) => {
    requests++;
    assert.equal(url, "https://backend.telegraphprotocol.com/engine/ask");
    assert.equal(init.headers.authorization, "Bearer anjoman_fixture");
    assert.deepEqual(JSON.parse(init.body), { intent, params, paymentMethod: "escrow" });
    assert.equal(JSON.parse(await readFile(path, "utf8")).status, "started");
    return Response.json(reply());
  };
  try {
    const env = { TELEGRAPH_API_KEY: "anjoman_fixture" };
    assert.equal(await main(args, fetchImpl, env), "READY_FOR_SIMULATION");
    await assert.rejects(main(args, fetchImpl, env), { code: "EEXIST" });
    assert.equal(requests, 1);
    assert.doesNotMatch(await readFile(path, "utf8"), /anjoman_fixture/);
  } finally {
    await rm(temp, { recursive: true, force: true });
  }
});
