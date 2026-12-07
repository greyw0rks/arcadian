import assert from "node:assert/strict";
import { test } from "node:test";
import { createClient } from "@libsql/client";
import { addMonitor, initializeMonitor, runTvlMonitor } from "./operator-monitor";
import { automationPolicy, claimAlert, initializeAutomation, performQueuedReview, queueAlert, setAutomation } from "./automatic-reviews";
import { BASE_WETH } from "./simulation-tokens";

test("monitor automation requires an opt-in, one job per crossing and a single durable claim", async () => {
  const client = createClient({ url: ":memory:" });
  try {
    await initializeMonitor(client);
    await initializeAutomation(client);
    const ruleId = (await addMonitor(client, { network: "Base", thresholdUsd: 100 }))!;
    await runTvlMonitor(client, async () => ({ date: 1, tvl: 60 }));
    assert.equal((await queueAlert(client, new Date())).rowsAffected, 0);
    await setAutomation(client, ruleId, automationPolicy({ subject: { chain: "Base", tokenAddress: BASE_WETH, notionalUsd: 1000 }, maximumSpendUsdc: "0.05" }));
    await client.execute("UPDATE arcadian_tvl_alerts SET reported_at='2000-01-01T00:00:00.000Z'");
    assert.equal((await queueAlert(client, new Date())).rowsAffected, 0);
    await runTvlMonitor(client, async () => ({ date: 2, tvl: 120 }));
    await runTvlMonitor(client, async () => ({ date: 3, tvl: 50 }));
    assert.equal((await queueAlert(client, new Date())).rowsAffected, 1);
    assert.equal((await queueAlert(client, new Date())).rowsAffected, 0);
    let calls = 0;
    const fired = await performQueuedReview(client, async (id, subject, cap) => {
      calls++;
      assert.match(id, /^[a-f0-9-]{36}$/);
      assert.equal(subject.tokenAddress, BASE_WETH);
      assert.equal(cap, 50_000n);
      return { state: "recovery_required", detail: "fixture" };
    });
    assert.equal(fired.state, "recovery_required");
    assert.equal(calls, 1);
    assert.equal(await claimAlert(client, new Date()), null);
    await setAutomation(client, ruleId, null);
    assert.equal((await queueAlert(client, new Date())).rowsAffected, 0);
  } finally { client.close(); }
});
