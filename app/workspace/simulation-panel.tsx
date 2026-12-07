"use client";

import { useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { BASE_USDC, BASE_WETH } from "@/lib/simulation-tokens";
import type { SimulationResult } from "@/lib/simulation";
import { Icon } from "./workspace-icon";

function ImpactSamples({ curve, limit }: { curve: SimulationResult["curve"]; limit: number }) {
  const [active, setActive] = useState(0);
  const selected = curve[active];
  const maximum = Math.max(1, ...curve.map(point => point.priceImpactBps ?? 0));
  return <div className="arc-impact-chart">
    <div className="arc-impact-bars" role="img" aria-label="Price impact by tested input size. Exact values are in the table.">
      {curve.map((point, index) => <div key={index} data-active={index === active}>
        <span style={{ height: (point.priceImpactBps === null ? 0 : Math.max(4, point.priceImpactBps / maximum * 100)) + "%" }} data-over={point.priceImpactBps !== null && point.priceImpactBps > limit}/>
      </div>)}
    </div>
    <label>Tested trade size<input type="range" min="0" max={curve.length - 1} step="1" value={active}
      aria-valuetext={selected.amountIn + " tokens"} onChange={event => setActive(Number(event.target.value))}/></label>
    <p aria-live="polite"><strong>{selected.amountIn} tokens in</strong> · {selected.priceImpactBps === null ? "Quote unavailable" : selected.priceImpactBps + " bps price impact"}</p>
  </div>;
}

export function SimulationPanel() {
  const [tokenIn, setTokenIn] = useState<string>(BASE_USDC);
  const [tokenOut, setTokenOut] = useState<string>(BASE_WETH);
  const [mode, setMode] = useState("exact-input");
  const [amount, setAmount] = useState("1000");
  const [slippageBps, setSlippage] = useState("50");
  const [impact, setImpact] = useState("100");
  const [result, setResult] = useState<SimulationResult | null>(null);
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  const [expired, setExpired] = useState(false);

  useEffect(() => {
    if (!result) return;
    const delay = Date.parse(result.expiresAt) - Date.now();
    setExpired(delay <= 0);
    if (delay <= 0) return;
    const timer = setTimeout(() => setExpired(true), delay);
    return () => clearTimeout(timer);
  }, [result]);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setPending(true);
    setResult(null);
    setError("");
    try {
      const response = await fetch("/api/simulation", { method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ tokenIn, tokenOut, amount, mode, slippageBps: Number(slippageBps), maxImpactBps: Number(impact) }) });
      const json = await response.json();
      if (!response.ok) throw new Error(json.error);
      setResult(json);
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "The quote is unavailable.");
    } finally {
      setPending(false);
    }
  }

  const best = result?.routes[0];
  return <>
    <div className="arc-columns">
      <section className="arc-card arc-pad"><h2>Quote parameters</h2><p>Base mainnet · Uniswap v3 and Aerodrome · ERC-20 pairs</p>
        <form className="arc-form" onSubmit={submit}>
          <label>Token to sell<input value={tokenIn} onChange={event => setTokenIn(event.target.value.trim())} required spellCheck={false}/></label>
          <label>Token to buy<input value={tokenOut} onChange={event => setTokenOut(event.target.value.trim())} required spellCheck={false}/></label>
          <button type="button" className="arc-secondary" onClick={() => { setTokenIn(tokenOut); setTokenOut(tokenIn); }}>Reverse pair</button>
          <div className="arc-form-row"><label>Quote mode<select value={mode} onChange={event => setMode(event.target.value)}><option value="exact-input">Exact input</option><option value="exact-output">Exact output</option></select></label>
          <label>{mode === "exact-input" ? "Input amount" : "Target output amount"}<input value={amount} onChange={event => setAmount(event.target.value)} inputMode="decimal" required/></label></div>
          <div className="arc-form-row"><label>Slippage tolerance (bps)<input value={slippageBps} onChange={event => setSlippage(event.target.value)} type="number" min="0" max="1000" step="1" required/></label><label>Price impact limit (bps)<input value={impact} onChange={event => setImpact(event.target.value)} type="number" min="1" max="5000" step="1" required/></label></div>
          <button className="arc-primary" disabled={pending}><Icon name="sliders" size={16}/>{pending ? "Quoting at a pinned block…" : "Simulate trade"}</button>
        </form>
      </section>
      <section className="arc-card arc-pad" aria-live="polite"><h2>Execution quote</h2>
        {error && <p role="alert">{error}</p>}
        {pending && <p>Querying available fee tiers.</p>}
        {!result && !pending && !error && <p>Run a quote to compare output, fee tiers and price impact.</p>}
        {result && <><p>{result.source} · <a className="arc-pos" href={`https://basescan.org/block/${result.block}`}>Block {result.block}</a> · {expired ? "Expired" : "60-second quote window"}</p>
          <p>Observed {result.observedAt}</p>
          {best ? <ul className="arc-list arc-spacer">
            <li><span>Input amount</span><strong>{best.amountIn}</strong></li>
            <li><span>Output amount</span><strong>{best.amountOut}</strong></li>
            <li><span>{result.mode === "exact-input" ? "Minimum output" : "Maximum input"}</span><strong>{best.limit}</strong></li>
            <li><span>Price impact (fee excluded)</span><strong>{best.priceImpactBps} bps</strong></li>
            <li><span>Best quoted venue</span><strong>{best.venue}</strong></li>
            <li><span>Best quoted fee tier</span><strong>{best.feeTierBps} bps</strong></li>
            <li><span>Quoter gas units</span><strong>{best.quoterGas ?? "Unavailable"}</strong></li>
          </ul> : <p>Neither a complete route nor a usable quote was returned for the supplied amount.</p>}
          {!!result.unavailableVenues?.length && <p>Venue unavailable: {result.unavailableVenues.join(", ")}.</p>}
          {result.unquotedFeeTiers.length > 0 && <p>Fee tiers without a successful RPC quote: {result.unquotedFeeTiers.join(", ")} bps.</p>}
          {result.limitations.map(item => <p key={item}>{item}</p>)}
          <Link href={`/desk?chain=Base&token=${encodeURIComponent(result.tokenOut)}`} className="arc-secondary arc-spacer">Review output token <Icon name="arrow" size={14}/></Link>
        </>}
      </section>
    </div>
    {!!result?.routes.length && <section className="arc-card arc-opportunities"><div className="arc-card-heading"><h2>Quoted pools</h2></div><div className="arc-table-scroll">
      <table><thead><tr><th>Venue</th><th>Pool address</th><th>Fee tier</th><th>Input</th><th>Output</th><th>Price impact</th><th>Ticks crossed</th></tr></thead>
      <tbody>{result.routes.map(route => <tr key={route.pool}><td>{route.venue}</td><td><a href={`https://basescan.org/address/${route.pool}`}>{route.pool}</a></td>
        <td>{route.feeTierBps} bps</td><td>{route.amountIn}</td><td>{route.amountOut}</td><td>{route.priceImpactBps} bps</td><td>{route.ticksCrossed ?? "—"}</td></tr>)}</tbody></table></div></section>}
    {!!result?.curve.length && <section className="arc-card arc-opportunities arc-spacer">
      <div className="arc-card-heading"><div><h2>Execution size samples</h2><p>Same block and best fee tier. Largest sampled input within {result.maxImpactBps} bps: {result.largestTestedInput ?? "None"}.</p></div></div>
      <ImpactSamples curve={result.curve} limit={result.maxImpactBps}/>
      <div className="arc-table-scroll"><table><thead><tr><th>Input</th><th>Quoted output</th><th>Price impact (fee excluded)</th><th>Impact limit</th></tr></thead>
        <tbody>{result.curve.map((point, index) => <tr key={index}><td>{point.amountIn}</td><td>{point.amountOut ?? "—"}</td>
          <td>{point.priceImpactBps ?? "—"}</td><td>{point.priceImpactBps === null ? "Unavailable" : point.priceImpactBps <= result.maxImpactBps ? "Within limit" : "Above limit"}</td></tr>)}</tbody>
      </table></div></section>}
  </>;
}
