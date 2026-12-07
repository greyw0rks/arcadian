"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import { count, label, percent, usd } from "./format";
import { Icon } from "./workspace-icon";

type Score = { protocol: string; chain: string; symbol: string; risk_score: number; confidence: number; verdict: string; components: Record<string, number>; flags: string[] };
type Ranked = Score & { apy: number; tvl_usd: number };
type Result = Score & { ranked?: Ranked[]; apy_bps: number; tvl_k: number; explanation?: string; pool_id?: string; sources?: string[]; data_sources?: string[]; pools_scanned?: number; error?: string; suggestions?: string[] };
const factors: [string, string, number][] = [
  ["apy_credibility", "APY credibility", 20], ["liquidity_depth", "Pool liquidity and TVL", 20],
  ["exploit_history", "Exploit history", 20], ["protocol_maturity", "Protocol maturity", 20],
  ["concentration", "Concentration and impermanent loss", 10], ["reward_token", "Reward token", 10],
];
const options = ["Ethereum", "Base", "Arbitrum", "Optimism", "Polygon", "Solana"];

export function ResearchPanel({ risk }: { risk?: boolean }) {
  const [chain, setChain] = useState("Ethereum");
  const [asset, setAsset] = useState("USDC");
  const [question, setQuestion] = useState("");
  const [mode, setMode] = useState<"structured" | "question">("structured");
  const [result, setResult] = useState<Result | null>(null);
  const [detail, setDetail] = useState<Score | null>(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const request = useRef<AbortController | null>(null);

  async function query(body: object) {
    request.current?.abort();
    const controller = new AbortController();
    request.current = controller;
    setPending(true);
    setResult(null);
    setDetail(null);
    setError("");
    try {
      const response = await fetch("/api/telegraph/risk", { method: "POST", signal: controller.signal, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      const data: Result = await response.json();
      if (!response.ok || data.error) throw new Error(data.error || "Research source unavailable.");
      if (!controller.signal.aborted) { setResult(data); setDetail(data.ranked?.[0] ?? data); }
    } catch (failure) {
      if (!controller.signal.aborted) setError((failure as Error).message);
    } finally {
      if (!controller.signal.aborted) setPending(false);
    }
  }

  useEffect(() => {
    const params = new URLSearchParams(location.search);
    const chosen = params.get("chain");
    const asked = params.get("query")?.trim().slice(0, 300);
    const symbol = params.get("asset");
    const pool = params.get("pool");
    if (chosen) setChain(chosen);
    if (symbol) setAsset(symbol);
    if (asked) { setQuestion(asked); setMode("question"); void query({ query: asked }); }
    else if (pool) void query({ pool_id: pool });
    else if (chosen && symbol) void query({ chain: chosen, asset: symbol });
    return () => request.current?.abort();
  }, []);

  function submit(event: FormEvent) {
    event.preventDefault();
    void query(mode === "question" ? { query: question.trim() } : { chain, asset: asset.trim().toUpperCase() });
  }

  return <>
    <div className="arc-columns"><section className="arc-card arc-pad"><h2>{risk ? "Assess a market" : "Find protocols and yields"}</h2>
      <p>Use the structured fields or ask a question about an asset and chain.</p>
      <div className="arc-ranges arc-spacer" aria-label="Research input mode"><button aria-pressed={mode === "structured"} onClick={() => setMode("structured")}>Filters</button>
        <button aria-pressed={mode === "question"} onClick={() => setMode("question")}>Ask a question</button></div>
      <form className="arc-form" onSubmit={submit}>
        {mode === "question" ? <label>Question<input value={question} onChange={event => setQuestion(event.target.value)} placeholder="How risky is USDC on Base?" maxLength={300} required/></label>
          : <div className="arc-form-row"><label>Network<input value={chain} onChange={event => setChain(event.target.value)} list="arc-research-networks" required maxLength={30}/><datalist id="arc-research-networks">{options.map(option => <option key={option} value={option}/>)}</datalist></label>
            <label>Asset<input value={asset} onChange={event => setAsset(event.target.value)} required maxLength={50}/></label></div>}
        <button className="arc-primary" disabled={pending}><Icon name="search" size={16}/>{pending ? "Evaluating pools…" : "Run research"}</button>
      </form>
      {mode === "structured" && <div className="arc-filter-chips" aria-label="Common networks">
        {options.slice(0,4).map(network => <button key={network} type="button" aria-pressed={network === chain} onClick={() => setChain(network)}>{network}</button>)}
      </div>}
      {error && <p role="alert" className="amber">{error}</p>}
    </section><section className="arc-card arc-pad" aria-live="polite"><h2>{detail ? label(detail.protocol) + " · Risk factors" : "Risk methodology"}</h2>
      <p>{detail ? `Score ${detail.risk_score}/100 · ${label(detail.verdict?.replaceAll("_", "-") ?? "unclassified")} · ${detail.confidence}% source confidence` : "Six factors contribute to a 0–100 score. A higher number indicates more measured risk."}</p>
      <ul className="arc-list arc-spacer">{factors.map(([key, title, max]) => <li key={key}><span>{title}</span><strong>{detail ? (detail.components[key] ?? "—") + " / " + max : "0–" + max}</strong></li>)}</ul>
    </section></div>
    {result && <section className="arc-card arc-opportunities"><div className="arc-card-heading"><div><h2>Research results</h2><p>{result.pools_scanned !== undefined ? `${count(result.pools_scanned)} pools scored · ${result.chain}` : result.chain}</p></div><Link href="/simulation" className="arc-secondary">Check execution</Link></div>
      {result.ranked?.length ? <div className="arc-table-scroll"><table><thead><tr><th>Protocol</th><th>Asset</th><th>Risk</th><th>APY</th><th>Pool TVL</th><th>Confidence</th><th>Factors</th></tr></thead>
        <tbody>{result.ranked.map((row, index) => <tr key={row.protocol + index}><td><div className="arc-protocol"><span className={"arc-protocol-logo tint-" + (index % 4)} aria-hidden="true">{row.protocol.slice(0,1).toUpperCase()}</span>{label(row.protocol)}</div></td><td>{row.symbol}</td><td>
          <span className="arc-risk-pill" data-risk={row.verdict}>{row.risk_score}/100 · {label((row.verdict ?? "Unclassified").replaceAll("_", "-"))}</span></td>
          <td>{percent(row.apy)}</td><td>{usd(row.tvl_usd, true)}</td><td>{row.confidence}%</td><td><button className="arc-secondary" aria-pressed={detail === row} onClick={() => setDetail(row)}>Inspect</button></td></tr>)}</tbody></table></div>
        : <div className="arc-pad"><p>{result.symbol} · {percent(result.apy_bps / 100)} APY · {usd(result.tvl_k * 1000, true)} pool TVL</p>
          {result.explanation && <p>{result.explanation}</p>}</div>}
      {detail?.flags?.length ? <div className="arc-pad"><h3>Flags for {label(detail.protocol)}</h3><ul className="arc-list">{detail.flags.map(flag => <li key={flag}>{flag}</li>)}</ul></div> : null}
      {!!result.data_sources?.length && <details className="arc-pad arc-disclosure"><summary>Reported data sources</summary><p>{result.data_sources.join(" · ")}</p></details>}
    </section>}
  </>;
}
