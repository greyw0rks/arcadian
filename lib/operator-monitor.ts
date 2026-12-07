import { randomUUID } from "node:crypto";
import type { Client } from "@libsql/client";
import { configuredReviewStore } from "@/agent/store";
import { MARKET_NETWORKS, type MarketNetwork } from "./market-networks";

const schema = [
  `CREATE TABLE IF NOT EXISTS arcadian_tvl_rules (
    id TEXT PRIMARY KEY, network TEXT NOT NULL, threshold_usd REAL NOT NULL, created_at TEXT NOT NULL,
    observed_at INTEGER, observed_usd REAL, below INTEGER
  )`,
  `CREATE TABLE IF NOT EXISTS arcadian_tvl_alerts (
    rule_id TEXT NOT NULL, observed_at INTEGER NOT NULL, network TEXT NOT NULL,
    observed_usd REAL NOT NULL, threshold_usd REAL NOT NULL, reported_at TEXT NOT NULL,
    PRIMARY KEY (rule_id, observed_at)
  )`,
];

export function monitorRule(value: unknown) {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error("Provide a monitoring rule.");
  const { network, thresholdUsd } = value as Record<string, unknown>;
  if (!MARKET_NETWORKS.includes(network as MarketNetwork)) throw new Error("Select a supported network.");
  if (typeof thresholdUsd !== "number" || !Number.isFinite(thresholdUsd) || thresholdUsd < 1 || thresholdUsd > 1e15) {
    throw new Error("The threshold must be between 1 and 1 quadrillion USD.");
  }
  return { network: network as MarketNetwork, thresholdUsd };
}

export async function initializeMonitor(client: Client) {
  await client.batch(schema, "write");
}

export async function withMonitor<T>(use: (client: Client) => Promise<T>) {
  const store = await configuredReviewStore();
  try {
    await initializeMonitor(store.client);
    return await use(store.client);
  } finally {
    store.client.close();
  }
}

export async function readMonitor(client: Client) {
  const [rules, alerts] = await client.batch([
    "SELECT * FROM arcadian_tvl_rules ORDER BY created_at DESC LIMIT 100",
    "SELECT * FROM arcadian_tvl_alerts ORDER BY reported_at DESC, rule_id LIMIT 100",
  ], "read");
  return { rules: rules.rows, alerts: alerts.rows };
}

export async function addMonitor(client: Client, rule: ReturnType<typeof monitorRule>) {
  const id = randomUUID();
  const result = await client.execute({
    sql: `INSERT INTO arcadian_tvl_rules (id, network, threshold_usd, created_at)
      SELECT ?, ?, ?, ? WHERE (SELECT COUNT(*) FROM arcadian_tvl_rules) < 100`,
    args: [id, rule.network, rule.thresholdUsd, new Date().toISOString()],
  });
  return result.rowsAffected === 1 ? id : null;
}

type Observation = { date: number; tvl: number };
async function observation(network: MarketNetwork): Promise<Observation | null> {
  try {
    const response = await fetch(`https://api.llama.fi/v2/historicalChainTvl${network === "All networks" ? "" : "/" + network}`,
      { signal: AbortSignal.timeout(7000), cache: "no-store" });
    if (!response.ok) return null;
    const data: unknown = await response.json();
    if (!Array.isArray(data)) return null;
    const now = Date.now() / 1000;
    return data.filter((point): point is Observation => !!point && Number.isInteger(point.date) &&
      point.date <= now && now - point.date <= 259200 && Number.isFinite(point.tvl) && point.tvl >= 0)
      .sort((a, b) => b.date - a.date)[0] ?? null;
  } catch {
    return null;
  }
}

export async function runTvlMonitor(client: Client, read = observation) {
  const { rows } = await client.execute("SELECT id, network FROM arcadian_tvl_rules");
  const networks = [...new Set(rows.map(row => row.network as MarketNetwork))].filter(network => MARKET_NETWORKS.includes(network));
  const readings = new Map(await Promise.all(networks.map(async network => [network, await read(network)] as const)));
  const commands = rows.flatMap(row => {
    const point = readings.get(row.network as MarketNetwork);
    if (!point) return [];
    return [{
      sql: `INSERT INTO arcadian_tvl_alerts (rule_id, observed_at, network, observed_usd, threshold_usd, reported_at)
        SELECT id, ?, network, ?, threshold_usd, ? FROM arcadian_tvl_rules
        WHERE id = ? AND (observed_at IS NULL OR observed_at < ?) AND COALESCE(below, 0) = 0 AND ? < threshold_usd
        ON CONFLICT(rule_id, observed_at) DO NOTHING`,
      args: [point.date, point.tvl, new Date().toISOString(), row.id, point.date, point.tvl],
    }, {
      sql: `UPDATE arcadian_tvl_rules SET observed_at = ?, observed_usd = ?, below = (? < threshold_usd)
        WHERE id = ? AND (observed_at IS NULL OR observed_at < ?)`,
      args: [point.date, point.tvl, point.tvl, row.id, point.date],
    }];
  });
  const results = commands.length ? await client.batch(commands, "write") : [];
  return {
    checked: commands.length / 2,
    newAlerts: results.filter((_, index) => index % 2 === 0).reduce((sum, result) => sum + result.rowsAffected, 0),
    unavailable: networks.filter(network => !readings.get(network)),
  };
}
