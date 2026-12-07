"use client";

import Link from "next/link";
import { useEffect, useState, type FormEvent } from "react";
import { MARKET_NETWORKS } from "@/lib/market-networks";
import type { MarketSnapshot } from "@/lib/markets";
import { percent, usd } from "./format";
import { Icon } from "./workspace-icon";

function useLocal<T>(key: string, initial: T) {
  const [state, setState] = useState<T>(initial);
  const [ready, setReady] = useState(false);
  const [failure, setFailure] = useState("");
  useEffect(() => {
    try {
      const value = localStorage.getItem(key);
      if (value !== null) setState(JSON.parse(value) as T);
    } catch {
      setFailure("Saved workspace data could not be loaded.");
    }
    setReady(true);
  }, [key]);
  function save(next: T) {
    try {
      localStorage.setItem(key, JSON.stringify(next));
      setState(next);
      setFailure("");
    } catch {
      setFailure("Browser storage is unavailable. Changes could not be saved.");
    }
  }
  return { state, save, failure, ready };
}

type Position = { id: string; asset: string; network: string; usd: number };
type Rule = {
  id: string; network: string; belowUsd: number; last: "idle" | "ok" | "triggered" | "unknown";
  observed?: number; checkedAt?: string;
};
type Alert = { id: string; network: string; value: number; threshold: number; at: string };
type Watch = { id: string; asset: string; network: string };
const networks = MARKET_NETWORKS.slice(1);

function NetworkPicker({ global = false }: { global?: boolean }) {
  return <label>Network<select name="network">{(global ? MARKET_NETWORKS : networks).map(network => <option key={network}>{network}</option>)}</select></label>;
}

export function Watchlist() {
  const records = useLocal<Watch[]>("arcadian:watchlist", []);
  function add(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const asset = String(data.get("asset")).trim().toUpperCase();
    const network = String(data.get("network"));
    if (!asset || records.state.some(item => item.asset === asset && item.network === network)) return;
    records.save([...records.state, { id: crypto.randomUUID(), asset, network }]);
    event.currentTarget.reset();
  }
  return <div className="arc-columns">
    <section className="arc-card arc-pad"><h2>Follow an asset</h2><form className="arc-form" onSubmit={add}>
      <label>Asset symbol<input name="asset" placeholder="USDC" required maxLength={24}/></label><NetworkPicker/>
      <button className="arc-primary" disabled={!records.ready}><Icon name="plus" size={16}/> Add to watchlist</button>
    </form>{records.failure && <p role="alert">{records.failure}</p>}</section>
    <section className="arc-card arc-pad"><h2>Watched assets</h2><div className="arc-records">
      {!records.state.length && <p>Saved assets appear here with a link to research.</p>}
      {records.state.map(item => <div className="arc-record" key={item.id}><div><strong>{item.asset}</strong><small>{item.network}</small></div>
        <div className="arc-inline"><Link className="arc-secondary" href={`/research?${new URLSearchParams({ chain: item.network, asset: item.asset })}`}>Research</Link>
        <button className="arc-icon" aria-label={`Remove ${item.asset} on ${item.network}`} onClick={() => records.save(records.state.filter(row => row.id !== item.id))}><Icon name="close" size={16}/></button></div></div>)}
    </div></section>
  </div>;
}

export function Positions({ treasury }: { treasury: boolean }) {
  const records = useLocal<Position[]>("arcadian:positions", []);
  const policy = useLocal<number>("arcadian:max-concentration", 50);
  const total = records.state.reduce((sum, row) => sum + row.usd, 0);
  const exposure = new Map<string, number>();
  for (const position of records.state) exposure.set(position.network, (exposure.get(position.network) ?? 0) + position.usd);
  const breakdown = [...exposure].sort((a, b) => b[1] - a[1]);
  const colors = ["#d04c64", "#805fb6", "#4086a5", "#498571", "#ad631b", "#9a5d62"];
  const assets = new Map<string, number>();
  for (const position of records.state) assets.set(position.asset, (assets.get(position.asset) ?? 0) + position.usd);
  const ordered = [...assets].sort((a, b) => b[1] - a[1]);
  const top = ordered.slice(0, 5);
  const rest = ordered.slice(5).reduce((sum, [, value]) => sum + value, 0);
  if (rest) top.push(["Other assets", rest]);
  let filled = 0;
  const segments = top.map(([asset, value], index) => {
    const start = filled;
    filled += value / total * 100;
    return { asset, value, start, end: filled, color: colors[index] };
  });
  function add(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const asset = String(form.get("asset")).trim().toUpperCase();
    const value = Number(form.get("usd"));
    if (!asset || !Number.isFinite(value) || value <= 0) return;
    records.save([...records.state, { id: crypto.randomUUID(), asset, usd: value, network: String(form.get("network")) }]);
    event.currentTarget.reset();
  }
  return <>
    <div className="arc-columns">
      <section className="arc-card arc-pad"><h2>{treasury ? "Treasury policy" : "Record exposure"}</h2>
        {treasury ? <form className="arc-form" onSubmit={event => {
          event.preventDefault();
          policy.save(Number(new FormData(event.currentTarget).get("maximum")));
        }}>
          {policy.ready && <label>Maximum concentration per network (%)<input name="maximum" defaultValue={policy.state} type="number" min="1" max="100" step="1" required/></label>}
          <button className="arc-primary" disabled={!policy.ready}>Save policy</button>
          {policy.failure && <p role="alert">{policy.failure}</p>}
        </form> : <form className="arc-form" onSubmit={add}>
          <div className="arc-form-row"><label>Asset symbol<input name="asset" placeholder="USDC" required maxLength={24}/></label><NetworkPicker/></div>
          <label>Position value (USD)<input name="usd" type="number" min=".01" max="1000000000000000" step=".01" required/></label>
          <button className="arc-primary" disabled={!records.ready}>Add position</button>
          {records.failure && <p role="alert">{records.failure}</p>}
        </form>}
      </section>
      <section className="arc-card arc-pad"><h2>Network concentration</h2><p>Recorded exposure · <strong>{usd(total)}</strong></p>
        <ul className="arc-list arc-spacer">{breakdown.map(([network, value]) => {
          const share = value / total * 100;
          return <li key={network}><span>{network}</span><strong>{percent(share)}</strong><span className={share > policy.state ? "amber" : "mint"}>{share > policy.state ? "Above limit" : "Within limit"}</span></li>;
        })}</ul>{!breakdown.length && <p>Record positions in Portfolio to see network concentration.</p>}
        {treasury && total > 0 && <p>A 25% uniform valuation drawdown would reduce the recorded portfolio to <strong>{usd(total * .75)}</strong>.</p>}
      </section>
    </div>
    {!treasury && <section className="arc-card arc-pad arc-allocation"><div><h2>Asset allocation</h2><p>Based on your recorded USD valuations.</p></div>
      {segments.length ? <div className="arc-allocation-body"><div className="arc-donut" aria-hidden="true"
        style={{ background: "conic-gradient(" + segments.map(slice => slice.color + " " + slice.start + "% " + slice.end + "%").join(",") + ")" }}>
        <span><strong>{usd(total, true)}</strong><small>Recorded value</small></span></div>
        <ul className="arc-list">{segments.map(slice => <li key={slice.asset}><span><i style={{ background: slice.color }}/>{slice.asset}</span><strong>{percent(slice.value / total * 100)}</strong></li>)}</ul>
      </div> : <p>Add a position to see its share of your portfolio.</p>}
    </section>}
    <section className="arc-card arc-pad"><h2>Recorded positions</h2><p>Manual USD valuations stored in this browser.</p><div className="arc-records">
      {records.state.map(position => <div className="arc-record" key={position.id}><div><strong>{position.asset}</strong><small>{position.network}</small></div><strong>{usd(position.usd)}</strong>
        {!treasury && <button className="arc-icon" aria-label={`Remove ${position.asset} exposure`} onClick={() => records.save(records.state.filter(row => row.id !== position.id))}><Icon name="close" size={16}/></button>}</div>)}
      {!records.state.length && <Link className="arc-secondary" href="/portfolio">Open Portfolio</Link>}
    </div></section>
  </>;
}

export function Monitor() {
  const records = useLocal<{ rules: Rule[]; alerts: Alert[] }>("arcadian:monitor", { rules: [], alerts: [] });
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState("");
  const { rules, alerts } = records.state;

  function add(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const belowUsd = Number(form.get("below"));
    if (!Number.isFinite(belowUsd) || belowUsd <= 0) return;
    records.save({ alerts, rules: [...rules, { id: crypto.randomUUID(), network: String(form.get("network")), belowUsd, last: "idle" }] });
    event.currentTarget.reset();
  }

  async function check() {
    setBusy(true);
    setStatus("");
    try {
      const readings = new Map(await Promise.all([...new Set(rules.map(rule => rule.network))].map(async network => {
        try {
          const request = await fetch(`/api/markets?network=${encodeURIComponent(network)}`);
          if (!request.ok) return [network, null] as const;
          const data: MarketSnapshot = await request.json();
          const point = data.latest;
          return [network, point && Date.now() - point.date * 1000 < 3 * 86400_000 ? point : null] as const;
        } catch {
          return [network, null] as const;
        }
      })));
      const newAlerts: Alert[] = [];
      const now = new Date().toISOString();
      const updated = rules.map(rule => {
        const observed = readings.get(rule.network)?.tvl;
        if (observed === undefined) return { ...rule, observed, checkedAt: now };
        const below = observed < rule.belowUsd;
        if (below && rule.last !== "triggered") newAlerts.push({ id: crypto.randomUUID(), network: rule.network, value: observed, threshold: rule.belowUsd, at: now });
        return { ...rule, last: below ? "triggered" as const : "ok" as const, observed, checkedAt: now };
      });
      records.save({ rules: updated, alerts: [...newAlerts, ...alerts].slice(0, 100) });
      setStatus(readings.size && [...readings.values()].some(value => !value) ? "Some readings are missing or stale." : `Checked ${rules.length} rules. ${newAlerts.length} new alerts.`);
    } finally {
      setBusy(false);
    }
  }

  const poll = useLocal<boolean>("arcadian:monitor-auto", false);
  useEffect(() => {
    if (!poll.state || !rules.length || busy) return;
    const timer = setInterval(() => { if (document.visibilityState === "visible") void check(); }, 60_000);
    return () => clearInterval(timer);
  });
  return <>
    <div className="arc-columns">
      <section className="arc-card arc-pad"><h2>TVL threshold rule</h2><p>Track a new DefiLlama observation and alert when network liquidity falls below a threshold.</p>
        <form className="arc-form" onSubmit={add}><NetworkPicker global/><label>Alert below (USD)<input type="number" min="1" max="1000000000000000" step="1" name="below" required/></label>
          <button className="arc-primary" disabled={busy || !records.ready}>Save rule</button></form>
      </section>
      <section className="arc-card arc-pad"><h2>Monitoring rules</h2><div className="arc-inline arc-spacer"><button className="arc-secondary" disabled={busy || !rules.length} onClick={() => void check()}>{busy ? "Checking…" : "Check now"}</button>
        <label><input type="checkbox" checked={poll.state} onChange={event => poll.save(event.target.checked)}/> Poll while this page is open</label></div>
        {status && <p role="status">{status}</p>}{records.failure && <p role="alert">{records.failure}</p>}{poll.failure && <p role="alert">{poll.failure}</p>}
        <div className="arc-records">{rules.map(rule => <div className="arc-record" key={rule.id}><div><strong>{rule.network}</strong><small>Below {usd(rule.belowUsd)} · {rule.observed === undefined ? "Awaiting usable reading" : usd(rule.observed)}</small></div>
          <button className="arc-icon" disabled={busy} aria-label={`Remove rule for ${rule.network} at ${usd(rule.belowUsd)}`} onClick={() => records.save({ alerts, rules: rules.filter(row => row.id !== rule.id) })}><Icon name="close" size={16}/></button></div>)}</div>
      </section>
    </div>
    <section className="arc-card arc-pad"><h2>Alerts</h2><div className="arc-records">{alerts.map(alert => <div className="arc-record" key={alert.id}><div><strong>{alert.network} TVL crossed below {usd(alert.threshold)}</strong><small>{alert.at}</small></div><span className="amber">{usd(alert.value)}</span></div>)}
      {!alerts.length && <p>No threshold crossings have been observed.</p>}</div></section>
  </>;
}

export function Settings() {
  const preferences = useLocal("arcadian:preferences", { name: "Personal workspace", role: "Researcher", network: "Base", theme: "porcelain", density: "comfortable" });
  const [saved, setSaved] = useState(false);
  return <section className="arc-card arc-pad"><h2>Guest preferences</h2><p>Your watchlist, positions and alerts are stored in this browser.</p>
    {preferences.ready && <form className="arc-form" onSubmit={event => {
      event.preventDefault();
      const form = new FormData(event.currentTarget);
      const name = String(form.get("name")).trim();
      if (!name) return;
      preferences.save({ name, role: String(form.get("role")), network: String(form.get("network")), theme: String(form.get("theme")), density: String(form.get("density")) });
      dispatchEvent(new Event("arcadian:preferences"));
      setSaved(true);
    }}>
      <label>Workspace name<input name="name" required maxLength={40} defaultValue={preferences.state.name}/></label>
      <label>Profile<select name="role" defaultValue={preferences.state.role}><option>Researcher</option><option>Trader</option><option>Developer</option><option>Institution</option></select></label>
      <label>Preferred network<select name="network" defaultValue={preferences.state.network}>{MARKET_NETWORKS.map(network => <option key={network}>{network}</option>)}</select></label>
      <div className="arc-form-row"><label>Theme<select name="theme" defaultValue={["afterhours", "system"].includes(preferences.state.theme) ? preferences.state.theme : "porcelain"}><option value="porcelain">Porcelain</option><option value="afterhours">Afterhours</option><option value="system">System</option></select></label>
        <label>Density<select name="density" defaultValue={preferences.state.density ?? "comfortable"}><option value="compact">Compact</option><option value="comfortable">Comfortable</option></select></label></div>
      <button className="arc-primary">Save preferences</button>{preferences.failure ? <p role="alert">{preferences.failure}</p> : saved && <p role="status">Preferences saved.</p>}
    </form>}
  </section>;
}
