export const MARKET_NETWORKS = ["All networks", "Ethereum", "Base", "Arbitrum", "Optimism", "Polygon", "Solana"] as const;
export type MarketNetwork = typeof MARKET_NETWORKS[number];
