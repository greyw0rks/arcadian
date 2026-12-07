import { NextResponse } from "next/server";

const responses = {
  200: { description: "Successful response" },
  400: { description: "Invalid request" },
  503: { description: "Upstream or operator configuration unavailable" },
};
const body = (schema: object) => ({ required: true, content: { "application/json": { schema } } });
const subject = { type: "object", required: ["chain", "tokenAddress", "notionalUsd"], properties: {
  chain: { type: "string" }, tokenAddress: { type: "string", pattern: "^0x[a-fA-F0-9]{40}$" },
  notionalUsd: { type: "number", minimum: .01, maximum: 100_000_000 },
} };
const research = body({ type: "object", properties: {
  query: { type: "string" }, chain: { type: "string" }, asset: { type: "string" }, protocol: { type: "string" }, pool_id: { type: "string" },
} });
const id = { name: "id", in: "path", required: true, schema: { type: "string", format: "uuid" } };
const security = [{ operator: [] }];
const market = { summary: "Source-backed market snapshot", parameters: [
  { name: "network", in: "query", schema: { type: "string", default: "All networks" } },
], responses };
const quote = { summary: "Compare direct Uniswap v3 and Aerodrome volatile routes at one Base block", requestBody: body({
  type: "object", required: ["tokenIn", "tokenOut", "amount"], properties: {
    tokenIn: { type: "string" }, tokenOut: { type: "string" }, amount: { type: "string" },
    mode: { enum: ["exact-input", "exact-output"] }, slippageBps: { type: "integer", minimum: 0, maximum: 1000, default: 50 },
    maxImpactBps: { type: "integer", minimum: 1, maximum: 5000, default: 100 },
  },
}), responses };
const history = { summary: "Read the latest operator journal entries and costs", security, responses };
const evidence = { summary: "Read a specific review and its evidence", parameters: [id], security, responses };

export function GET() {
  return NextResponse.json({
    openapi: "3.1.0", info: { title: "Arcadian", version: "1.0.0" },
    components: { securitySchemes: { operator: { type: "apiKey", in: "header", name: "x-desk-token" } } },
    paths: {
      "/v1/markets": { get: market }, "/v1/yields": { get: market }, "/v1/protocols": { get: market },
      "/v1/assets": { get: { summary: "List yield chains and optional chain assets", parameters: [{ name: "chain", in: "query", schema: { type: "string" } }], responses } },
      "/v1/providers": { get: { summary: "Public provider catalog entries", responses } },
      "/v1/intents": { get: { summary: "Supported intents and advertised providers", responses } },
      "/v1/research/query": { post: { summary: "Research protocols and assets", requestBody: research, responses } },
      "/v1/risk/assess": { post: { summary: "Assess a pool or group of related pools", requestBody: research, responses } },
      "/v1/measurements": { post: { summary: "Measure reported TVL or supply yield", requestBody: body({
        type: "object", required: ["intent"], properties: { intent: { enum: ["TVL_LOOKUP_GENERAL", "CRYPTO_YIELD_RATE_GENERAL"] },
          protocol: { type: "string" }, chain: { type: "string" }, asset: { type: "string" }, pool_id: { type: "string" }, query: { type: "string" } },
      }), responses } },
      "/v1/trades/simulate": { post: quote },
      "/v1/liquidity/verify": { post: quote },
      "/v1/trades/review": { post: {
        summary: "Preview or authorize a paid Telegraph review",
        description: "Use preview=true for a read-only plan. Paid requests require x-desk-token and a stable UUID v4.",
        security: [{}, ...security], requestBody: body({ type: "object", required: ["subject"], properties: {
          subject, preview: { type: "boolean" }, maximumSpendUsdc: { type: "string" }, requestId: { type: "string", format: "uuid" },
        } }), responses,
      } },
      "/v1/reviews": { get: history }, "/v1/intelligence/spend": { get: history },
      "/v1/reviews/{id}": { get: evidence }, "/v1/reviews/{id}/evidence": { get: evidence },
      "/v1/reviews/{id}/reconcile": { post: {
        summary: "Recover an existing paid review", parameters: [id], security, requestBody: body({
          type: "object", properties: { transactions: { type: "object", additionalProperties: { type: "string" } } },
        }), responses,
      } },
      "/v1/memos/verify": { post: { summary: "Verify an exported signed memo", requestBody: body({
        type: "object", required: ["memo", "trustedSigner", "subject"], properties: { memo: { type: "object" },
          trustedSigner: { type: "string" }, subject },
      }), responses } },
    },
  });
}
