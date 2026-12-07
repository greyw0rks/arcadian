import { createClient } from "@libsql/client";
import assert from "node:assert/strict";
import { test } from "node:test";
import { addMonitor, initializeMonitor, monitorRule, readMonitor, runTvlMonitor } from "./operator-monitor";

test("durable threshold alerts deduplicate current observations and rearm after recovery", async () => {
  const client = createClient({ url: ":memory:" });
  try {
    await initializeMonitor(client);
    assert.throws(() => monitorRule({ network: "unsupported", thresholdUsd: 100 }));
    const id = await addMonitor(client, monitorRule({ network: "Base", thresholdUsd: 100 }));
    assert.ok(id);
    const sample = (date: number, tvl: number) => runTvlMonitor(client, async () => ({ date, tvl }));
    assert.equal((await sample(1, 80)).newAlerts, 1);
    assert.equal((await sample(1, 50)).newAlerts, 0);
    assert.equal((await sample(2, 75)).newAlerts, 0);
    assert.equal((await sample(3, 100)).newAlerts, 0);
    assert.equal((await sample(4, 95)).newAlerts, 1);
    assert.equal((await sample(2, 60)).newAlerts, 0);
    const { rules, alerts } = await readMonitor(client);
    assert.equal(rules[0].observed_usd, 95);
    assert.equal(alerts.length, 2);
  } finally {
    client.close();
  }
});
