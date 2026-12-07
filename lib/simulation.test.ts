import assert from "node:assert/strict";
import { test } from "node:test";
import { BASE_USDC, BASE_WETH, executionImpact, quoteInput, volatileInputForOutput } from "./simulation";

test("simulation rejects ambiguity in token, network, amount and slippage", () => {
  const input = { tokenIn: BASE_USDC, tokenOut: BASE_WETH, amount: "1000" };
  assert.equal(quoteInput(input).slippageBps, 50);
  assert.throws(() => quoteInput({ ...input, tokenOut: BASE_USDC.toLowerCase() }));
  assert.throws(() => quoteInput({ ...input, amount: "1e4" }));
  assert.throws(() => quoteInput({ ...input, chain: "Ethereum" }));
  assert.throws(() => quoteInput({ ...input, slippageBps: 1001 }));
});

test("impact compares output to the fee-adjusted pinned spot in both directions", () => {
  const q96 = 2n ** 96n;
  assert.equal(executionImpact(1000n, 990n, q96, true, 0), 100);
  assert.equal(executionImpact(1000n, 997n, q96, true, 3000), 0);
  assert.equal(executionImpact(1000n, 3960n, q96 * 2n, true, 0), 100);
  assert.equal(executionImpact(1000n, 245n, q96 * 2n, false, 0), 200);
});

test("Aerodrome exact output uses the minimum input after integer fee rounding", () => {
  const reserveIn = 50_000n;
  const reserveOut = 9_000n;
  const fee = 30n;
  function out(input: bigint) {
    const net = input - input * fee / 10_000n;
    return net * reserveOut / (reserveIn + net);
  }
  for (const target of [1n, 150n, 900n, 8999n]) {
    const input = volatileInputForOutput(target, reserveIn, reserveOut, fee)!;
    assert(out(input) >= target);
    assert(out(input - 1n) < target);
  }
  assert.equal(volatileInputForOutput(reserveOut, reserveIn, reserveOut, fee), null);
});
