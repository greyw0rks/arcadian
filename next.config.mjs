/** @type {import('next').NextConfig} */
const nextConfig = {
  serverExternalPackages: ["@libsql/client", "libsql"],
  async rewrites() {
    return [
      { source: "/v1/markets", destination: "/api/markets" },
      { source: "/v1/yields", destination: "/api/markets" },
      { source: "/v1/assets", destination: "/api/telegraph/universe" },
      { source: "/v1/protocols", destination: "/api/markets" },
      { source: "/v1/providers", destination: "/api/intelligence/providers" },
      { source: "/v1/intents", destination: "/api/intelligence/providers" },
      { source: "/v1/research/query", destination: "/api/telegraph/risk" },
      { source: "/v1/risk/assess", destination: "/api/telegraph/risk" },
      { source: "/v1/measurements", destination: "/api/telegraph/measure" },
      { source: "/v1/liquidity/verify", destination: "/api/simulation" },
      { source: "/v1/trades/simulate", destination: "/api/simulation" },
      { source: "/v1/trades/review", destination: "/api/desk" },
      { source: "/v1/monitors", destination: "/api/monitors" },
      { source: "/v1/reviews", destination: "/api/desk/history" },
      { source: "/v1/reviews/:id", destination: "/api/desk?requestId=:id" },
      { source: "/v1/reviews/:id/evidence", destination: "/api/desk?requestId=:id" },
      { source: "/v1/intelligence/spend", destination: "/api/desk/history" },
      { source: "/v1/memos/verify", destination: "/api/desk/verify" },
    ];
  },
};
export default nextConfig;
