export type TradeSubject = { chain: string; tokenAddress: string; notionalUsd: number };
export type QuoteRequest = { tokenIn: string; tokenOut: string; amount: string; slippageBps?: number; maxImpactBps?: number; mode?: "exact-input" | "exact-output" };

export class Arcadian {
  constructor(private origin: string, private operatorToken?: string, private transport: typeof fetch = fetch) {}

  private async request(path: string, body?: object, operator = false): Promise<unknown> {
    if (operator && !this.operatorToken) throw new Error("This call requires an operator token.");
    const headers: Record<string, string> = {};
    if (operator) headers["x-desk-token"] = this.operatorToken!;
    if (body) headers["Content-Type"] = "application/json";
    const response = await this.transport(new URL(path, this.origin), {
      headers, redirect: "error", method: body ? "POST" : "GET", body: body ? JSON.stringify(body) : undefined, signal: AbortSignal.timeout(125_000),
    });
    const result = await response.json();
    if (!response.ok) throw Object.assign(new Error(result.error ?? result.reason ?? `Arcadian HTTP ${response.status}`), { status: response.status, result });
    return result;
  }

  markets(network = "All networks") { return this.request("/v1/markets?" + new URLSearchParams({ network })); }
  research(query: string) { return this.request("/v1/research/query", { query }); }
  simulate(input: QuoteRequest) { return this.request("/v1/trades/simulate", input); }
  preview(subject: TradeSubject, maximumSpendUsdc: string) {
    return this.request("/v1/trades/review", { subject, maximumSpendUsdc, preview: true });
  }
  review(subject: TradeSubject, maximumSpendUsdc: string, requestId: string) {
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(requestId)) throw new Error("Provide a stable UUID v4.");
    return this.request("/v1/trades/review", { subject, maximumSpendUsdc, requestId }, true);
  }
  history() { return this.request("/v1/reviews", undefined, true); }
  reconcile(id: string, transactions: Record<string, string> = {}) {
    return this.request(`/v1/reviews/${encodeURIComponent(id)}/reconcile`, { transactions }, true);
  }
  verify(memo: unknown, trustedSigner: string, subject: TradeSubject) {
    return this.request("/v1/memos/verify", { memo, trustedSigner, subject });
  }
}
