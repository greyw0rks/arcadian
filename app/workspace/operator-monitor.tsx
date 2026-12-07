"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { TRADE_CHAINS } from "@/agent/policy";
import { MARKET_NETWORKS } from "@/lib/market-networks";
import { usd } from "./format";
import { Icon } from "./workspace-icon";

interface Rule { id: string; network: string; threshold_usd: number; observed_usd: number | null; observed_at: number | null }
interface Alert { rule_id: string; network: string; threshold_usd: number; observed_usd: number; observed_at: number }

type Automation = { enabled: boolean; rules: { rule_id: string; maximum_atomic: string }[];
  jobs: { id: string; rule_id: string; state: string; detail: string | null; updated_at: string }[] };

export function OperatorMonitor() {
  const [token, setToken] = useState("");
  const [data, setData] = useState<{ rules: Rule[]; alerts: Alert[] } | null>(null);
  const [automation, setAutomation] = useState<Automation | null>(null);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState("");

  async function loadAutomation(headers: Record<string, string>) {
    const response = await fetch("/api/monitors/automation", { headers, cache: "no-store" });
    if (!response.ok) throw new Error("Could not read the automation journal.");
    setAutomation(await response.json());
  }

  async function setRule(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const enabled = form.get("enabled") === "enable";
    const headers = { "x-desk-token": token, "Content-Type": "application/json" };
    setBusy(true);
    setStatus("");
    try {
      const response = await fetch("/api/monitors/automation", { method: "POST", headers, body: JSON.stringify({
        ruleId: form.get("rule"), enabled, ...(enabled ? { policy: {
          maximumSpendUsdc: form.get("spend"),
          subject: { tokenAddress: form.get("asset"), chain: form.get("chain"), notionalUsd: Number(form.get("notional")) },
        } } : {}),
      }) });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error);
      await loadAutomation(headers);
      setStatus(enabled ? "Automation policy saved." : "Automation policy disabled.");
    } catch (error) { setStatus((error as Error).message); }
    finally { setBusy(false); }
  }

  async function update(method = "GET", body?: object, id?: string) {
    const headers = { "x-desk-token": token, "Content-Type": "application/json" };
    const path = "/v1/monitors" + (id ? "?" + new URLSearchParams({ id }) : "");
    setBusy(true);
    setStatus("");
    try {
      const first = await fetch(path, { method, headers, body: body && JSON.stringify(body), cache: "no-store" });
      const output = await first.json();
      if (!first.ok) throw new Error(output.error);
      if (method === "GET") setData(output);
      else {
        const refresh = await fetch("/v1/monitors", { headers, cache: "no-store" });
        if (!refresh.ok) {
          setData(null);
          throw new Error("The rule changed, but the journal could not be refreshed.");
        }
        setData(await refresh.json());
      }
      await loadAutomation(headers);
      setStatus(method === "POST" ? "Operator rule saved." : method === "DELETE" ? "Operator rule removed." : "Operator journal loaded.");
    } catch (error) {
      setStatus((error as Error).message);
    } finally {
      setBusy(false);
    }
  }

  function create(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    void update("POST", { network: form.get("network"), thresholdUsd: Number(form.get("threshold")) });
  }

  return <section className="arc-card arc-pad arc-spacer">
    <h2>Server monitoring journal</h2><p>Operator rules persist in the shared journal. Each run of the TVL monitor worker evaluates the latest observation and records threshold crossings.</p>
    <form className="arc-form" onSubmit={event => { event.preventDefault(); void update(); }}>
      <label>Operator access token<input type="password" required autoComplete="off" value={token} disabled={busy}
        onChange={event => { setToken(event.target.value); setData(null); setAutomation(null); setStatus(""); }}/></label>
      <button className="arc-secondary" disabled={busy || !token}>Load operator rules</button>
    </form>
    {!!status && <p role="status">{status}</p>}
    {data && <>
      <form className="arc-form" onSubmit={create}><div className="arc-form-row">
        <label>Observed network<select name="network">{MARKET_NETWORKS.map(network => <option key={network}>{network}</option>)}</select></label>
        <label>Operator alert threshold (USD)<input name="threshold" type="number" min="1" max="1000000000000000" step="1" required/></label>
      </div><button className="arc-primary" disabled={busy}>Save operator rule</button></form>
      <div className="arc-records">{data.rules.map(rule => <div className="arc-record" key={rule.id}><div><strong>{rule.network}</strong>
        <small>Threshold {usd(rule.threshold_usd)} · {rule.observed_usd === null ? "Awaiting worker reading" : `Last observed ${usd(rule.observed_usd)}`}</small></div>
        <button className="arc-icon" disabled={busy} aria-label={`Remove operator rule for ${rule.network} at ${usd(rule.threshold_usd)}`} onClick={() => void update("DELETE", undefined, rule.id)}><Icon name="close" size={16}/></button></div>)}</div>
      <h3>Worker alerts</h3><ul className="arc-list">{data.alerts.map(alert => <li key={alert.rule_id + alert.observed_at}>
        <span>{alert.network} fell below {usd(alert.threshold_usd)} · {new Date(alert.observed_at * 1000).toISOString().slice(0, 10)}</span>
        <strong>{usd(alert.observed_usd)}</strong></li>)}</ul>
      {!data.alerts.length && <p>No recorded operator threshold crossings.</p>}
      {automation && <div className="arc-spacer"><h3>Automated intelligence purchases</h3>
        <p>{automation.enabled ? "The scheduled worker can use the configured testnet wallet on new TVL alerts." : "The scheduled worker has unattended payments disabled."} Each review uses the policy ceiling and the operator’s daily cap.</p>
        {!!data.rules.length && <form className="arc-form" onSubmit={setRule}>
          <div className="arc-form-row"><label>Monitoring rule<select name="rule">{data.rules.map(rule => <option key={rule.id} value={rule.id}>{rule.network} below {usd(rule.threshold_usd)}{automation.rules.some(item => item.rule_id === rule.id) ? " · opt-in saved" : ""}</option>)}</select></label>
          <label>Automation action<select name="enabled"><option value="enable">Authorize new alert reviews</option><option value="disable">Disable this rule’s automation</option></select></label></div>
          <label>Review token contract<input name="asset" placeholder="0x…" pattern="0x[0-9a-fA-F]{40}"/></label>
          <div className="arc-form-row"><label>Trading chain<select name="chain">{TRADE_CHAINS.map(chain => <option key={chain.id}>{chain.name}</option>)}</select></label>
          <label>Proposed notional (USD)<input name="notional" type="number" min=".01" step=".01" defaultValue="1000"/></label></div>
          <label>Per-review maximum (test USDC)<input name="spend" inputMode="decimal" defaultValue="0.05"/></label>
          <button className="arc-secondary" disabled={busy}>Save automation policy</button>
        </form>}
        <div className="arc-records">{automation.jobs.map(job => <div className="arc-record" key={job.id}><div><strong>{job.state.replaceAll("_", " ")}</strong><small>{job.detail ?? job.updated_at}</small></div>
          <Link className="arc-secondary" href={"/desk?" + new URLSearchParams({ review: job.id })}>Open journal</Link></div>)}</div>
      </div>}
    </>}
  </section>;
}
