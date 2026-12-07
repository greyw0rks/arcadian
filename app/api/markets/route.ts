import { NextResponse } from "next/server";
import { marketSnapshot } from "@/lib/markets";
import { MARKET_NETWORKS, type MarketNetwork } from "@/lib/market-networks";

export async function GET(request: Request) {
  const network = new URL(request.url).searchParams.get("network") ?? MARKET_NETWORKS[0];
  if (!MARKET_NETWORKS.includes(network as MarketNetwork)) {
    return NextResponse.json({ error: "Unsupported market network." }, { status: 400 });
  }
  const snapshot = await marketSnapshot(network as MarketNetwork);
  const available = snapshot.history.length || snapshot.opportunities.length || snapshot.stablecoins.length || snapshot.chains.length;
  return NextResponse.json(snapshot, { status: available ? 200 : 503 });
}
