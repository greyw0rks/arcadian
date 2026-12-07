"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { Icon } from "./workspace-icon";
import { label } from "./format";

interface JournalRow {
  id: string; subject: { chain: string; tokenAddress: string; notionalUsd: number };
  state: string; network: string; createdAt: string; verdict: string | null;
  cost: { totalUsdc: string; unsettledUsdc: string } | null;
}

interface ProviderRow { id: string; slug: string; intents: string[]; description: string; status: string }

export function ReviewJournal({ requests }: { requests: boolean }) {
  const [rows, setRows] = useState<JournalRow[] | null>(null);
  const [inspected, setInspected] = useState<unknown>(null);
  const [token, setToken] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function load(id?: string) {
    setBusy(true);
    setError("");
    setInspected(null);
    try {
      const response = await fetch(id ? `/api/desk?requestId=${encodeURIComponent(id)}` : "/api/desk/history",
        { headers: { "x-desk-token": token }, cache: "no-store" });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error ?? body.reason);
      if (id) setInspected(body);
      else setRows(body.reviews);
    } catch (failure) {
      if (!id) setRows(null);
      setError((failure as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return <>
    <section className="arc-card arc-pad"><h2>{requests ? "Request explorer" : "Operator journal"}</h2><p>Operator access unlocks the last 100 reviews, including payment status and raw request evidence.</p>
      <form className="arc-form" onSubmit={event => { event.preventDefault(); void load(); }}>
        <label>Operator access token<input required value={token} type="password" autoComplete="off" onChange={event => { setToken(event.target.value); setRows(null); setInspected(null); }}/></label>
        <button className="arc-primary" disabled={busy || !token}>{busy ? "Loading journal…" : "Load reviews"}</button>
        {error && <p role="alert" className="amber">{error}</p>}
      </form>
    </section>
    {rows && <section className="arc-card arc-opportunities arc-spacer"><div className="arc-card-heading"><h2>Journal entries</h2></div>
      <div className="arc-table-scroll"><table><thead><tr><th>Request</th><th>Trade chain</th><th>Decision</th><th>Payment network</th><th>Settled USDC</th><th>Unsettled USDC</th><th>Evidence</th></tr></thead>
        <tbody>{rows.map(row => <tr key={row.id}><td>{row.id}<br/>{row.createdAt}</td><td>{row.subject.chain}</td><td>{row.verdict ?? label(row.state)}</td><td>{row.network}</td>
          <td>{row.cost?.totalUsdc ?? "—"}</td><td>{row.cost?.unsettledUsdc ?? "—"}</td><td><button className="arc-secondary" disabled={busy} onClick={() => void load(row.id)}>Inspect</button></td></tr>)}
          {!rows.length && <tr><td colSpan={7} className="arc-empty">No recorded reviews.</td></tr>}</tbody></table></div></section>}
    {inspected !== null && <section className="arc-card arc-pad arc-spacer"><h2>Request evidence</h2>
      <div className="arc-inline arc-spacer"><Link className="arc-secondary" href="/verify">Open verifier</Link><button className="arc-secondary" onClick={() => {
        const blob = new Blob([JSON.stringify(inspected, null, 2)], { type: "application/json" });
        const url = URL.createObjectURL(blob);
        const anchor = document.createElement("a");
        anchor.href = url;
        anchor.download = "arcadian-review.json";
        anchor.click();
        URL.revokeObjectURL(url);
      }}>Export request</button></div>
      <pre className="arc-output" style={{ maxHeight: 560 }}>{JSON.stringify(inspected, null, 2)}</pre>
    </section>}
  </>;
}

export function Providers() {
  const [rows, setRows] = useState<ProviderRow[]>([]);
  const [intents, setIntents] = useState<string[]>([]);
  const [filter, setFilter] = useState("");
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);
  async function load() {
    setBusy(true);
    try {
      const response = await fetch("/api/intelligence/providers");
      const data = await response.json();
      if (!response.ok) throw new Error(data.error);
      setRows(data.providers);
      setIntents(data.intents);
      setStatus(`${data.providers.length} matching catalog entries.`);
    } catch (failure) {
      setStatus((failure as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return <>
    <section className="arc-card arc-pad"><h2>Arcadian measurements</h2><p>Arcadian’s public manifest describes protocol, chain and pool TVL plus supply APY excluding reward incentives. Provider activation can be checked in the network catalog.</p>
      <div className="arc-inline arc-spacer"><a className="arc-secondary" href="/telegraph-risk.yaml">Miner manifest <Icon name="external" size={14}/></a><Link className="arc-secondary" href="/developers">Measurement API</Link></div>
    </section>
    <section className="arc-card arc-pad arc-spacer"><h2>Telegraph provider catalog</h2><p>Browse advertised coverage for Arcadian’s review and measurement intents.</p>
      <div className="arc-inline arc-spacer"><button className="arc-primary" disabled={busy} onClick={() => void load()}>{busy ? "Loading…" : "Load catalog"}</button>
        {!!intents.length && <select aria-label="Filter by intent" value={filter} onChange={event => setFilter(event.target.value)}><option value="">All intents</option>{intents.map(item => <option key={item}>{item}</option>)}</select>}</div>
      <p role="status">{status}</p>
      <div className="arc-records">{rows.filter(row => !filter || row.intents.includes(filter)).map(row => <div className="arc-record" key={row.id + row.slug}><div><strong>{row.slug}</strong><small>{row.description}</small><small>{row.intents.join(", ")}</small></div><span className="arc-chip">{row.status}</span></div>)}</div>
    </section>
  </>;
}

export function Evaluation({ report }: { report: { rows: number; gate: string; scenarios: string; sha256: string } }) {
  return <div className="arc-columns"><section className="arc-card arc-pad"><h2>Liquidity depth benchmark</h2>
    <ul className="arc-list arc-spacer"><li><span>Published dataset rows</span><strong>{report.rows}</strong></li><li><span>Pinned dataset gate</span><strong>{report.gate}</strong></li><li><span>Synthetic policy checks</span><strong>{report.scenarios}</strong></li></ul>
    <pre className="arc-output">{report.sha256}</pre></section><section className="arc-card arc-pad"><h2>Evaluation scope</h2>
    <p>The repository publishes a dataset gate and synthetic policy results for subject binding, expiry and reserve substitution. Independent ranking impact still requires network evidence.</p>
    <p><a className="arc-secondary" href="https://github.com/greyw0rks/arcadian/tree/main/evaluation/liquidity-depth">Benchmark source <Icon name="external" size={14}/></a></p></section></div>;
}

export function Listings() {
  const [result, setResult] = useState<unknown>(null);
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    setBusy(true);
    setResult(null);
    setStatus("");
    try {
      const response = await fetch("/api/desk", { method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ preview: true, subject: { tokenAddress: fields.get("token"), chain: fields.get("chain"), notionalUsd: Number(fields.get("notional")) } }) });
      const body = await response.json();
      if (!response.ok) throw new Error(body.reason);
      setResult(body.plan);
      setStatus("Diligence plan generated. Security and market-integrity evidence are pending.");
    } catch (failure) {
      setStatus((failure as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return <div className="arc-columns"><section className="arc-card arc-pad"><h2>Listing candidate</h2>
    <form className="arc-form" onSubmit={submit}><label>Candidate token address<input name="token" required pattern="0x[0-9a-fA-F]{40}"/></label>
      <div className="arc-form-row"><label>Chain<select name="chain"><option>Base</option><option>Ethereum</option><option>Arbitrum</option><option>Optimism</option><option>Polygon</option></select></label>
        <label>Review reference notional (USD)<input name="notional" type="number" min="1" defaultValue="1000" required/></label></div>
      <button className="arc-primary" disabled={busy}>Preview diligence plan</button>
    </form></section><section className="arc-card arc-pad" aria-live="polite"><h2>Planned evidence</h2><p>{status || "Enter a candidate to create a listing diligence preview."}</p>
      {result !== null && <pre className="arc-output">{JSON.stringify(result, null, 2)}</pre>}<Link className="arc-secondary arc-spacer" href="/desk">Open Trade Desk</Link></section></div>;
}
