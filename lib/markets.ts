import { fetchPools } from "./defillama";
import { assetTokens } from "./discover";

import type { MarketNetwork } from "./market-networks";

interface Point { date: number; tvl: number }
interface Chain { name: string; tvl: number }
interface Stablecoin { name: string; symbol: string; price: number; circulating?: { peggedUSD?: number } }

async function source<T>(url: string): Promise<T> {
  const response = await fetch(url, { next: { revalidate: 300 }, signal: AbortSignal.timeout(7000) });
  if (!response.ok) throw new Error("Market source unavailable");
  return response.json() as Promise<T>;
}

export async function marketSnapshot(network: MarketNetwork) {
  const global = network === "All networks";
  const [history, chains, pools, stablecoins] = await Promise.allSettled([
    source<Point[]>(`https://api.llama.fi/v2/historicalChainTvl${global ? "" : "/" + network}`),
    source<Chain[]>("https://api.llama.fi/v2/chains"),
    fetchPools(),
    source<{ peggedAssets: Stablecoin[] }>("https://stablecoins.llama.fi/stablecoins?includePrices=true"),
  ]);
  const pointList = (history.status === "fulfilled" && Array.isArray(history.value) ? history.value : [])
    .filter(point => Number.isFinite(point.date) && Number.isFinite(point.tvl) && point.tvl >= 0)
    .sort((a, b) => a.date - b.date).slice(-365);
  const chainList = (chains.status === "fulfilled" && Array.isArray(chains.value) ? chains.value : [])
    .filter(chain => typeof chain.name === "string" && Number.isFinite(chain.tvl) && chain.tvl > 0)
    .sort((a, b) => b.tvl - a.tvl).slice(0, 12)
    .map(({ name, tvl }) => ({ name, tvl }));
  const poolList = (pools.status === "fulfilled" && Array.isArray(pools.value) ? pools.value : [])
    .filter(pool => (global || pool.chain === network) && Number.isFinite(pool.tvlUsd) && pool.tvlUsd > 0 &&
      pool.apy !== null && Number.isFinite(pool.apy) && !pool.outlier)
    .sort((a, b) => b.tvlUsd - a.tvlUsd);
  const opportunities = poolList.slice(0, 48).map(pool => ({
    id: pool.pool, protocol: pool.project, chain: pool.chain, asset: pool.symbol,
    tvlUsd: pool.tvlUsd, apy: pool.apy!, base: pool.apyBase, reward: pool.apyReward,
  }));
  const stables = ((stablecoins.status === "fulfilled" && Array.isArray(stablecoins.value.peggedAssets))
    ? stablecoins.value.peggedAssets : [])
    .filter(coin => Number.isFinite(coin.price) && coin.price > 0 && Number.isFinite(coin.circulating?.peggedUSD))
    .sort((a, b) => b.circulating!.peggedUSD! - a.circulating!.peggedUSD!).slice(0, 12)
    .map(coin => ({ name: coin.name, symbol: coin.symbol, price: coin.price, circulatingUsd: coin.circulating!.peggedUSD! }));
  const protocolCount = new Set(poolList.map(pool => pool.project)).size;
  const assets = new Set(poolList.flatMap(pool => assetTokens(pool.symbol)));
  return {
    network, fetchedAt: new Date().toISOString(), source: "DefiLlama", history: pointList,
    chains: chainList, opportunities, stablecoins: stables, poolCount: poolList.length,
    protocolCount, assetCount: assets.size, latest: pointList.at(-1) ?? null,
  };
}

export type MarketSnapshot = Awaited<ReturnType<typeof marketSnapshot>>;
