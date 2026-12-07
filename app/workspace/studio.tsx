"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { BASE_USDC, BASE_WETH } from "@/lib/simulation-tokens";
import { Icon } from "./workspace-icon";

const nodes = {
  markets: { label: "Base market snapshot", path: "/api/markets?network=Base", method: "GET" },
  measure: { label: "USDC supply yield", path: "/api/telegraph/measure", method: "POST",
    body: { intent: "CRYPTO_YIELD_RATE_GENERAL", protocol: "aave-v3", chain: "Base", asset: "USDC" } },
  simulate: { label: "Base USDC → WETH quote", path: "/api/simulation", method: "POST",
    body: { tokenIn: BASE_USDC, tokenOut: BASE_WETH, amount: "1000", slippageBps: 50 } },
  preview: { label: "Trade Desk preview", path: "/api/desk", method: "POST",
    body: { preview: true, subject: { chain: "Base", tokenAddress: BASE_WETH, notionalUsd: 1000 }, maximumSpendUsdc: "0.05" } },
} as const;
type Node = keyof typeof nodes;
type Outcome = { name: string; status: number; body: unknown };
const stepKeys = Object.keys(nodes) as Node[];
const teamTemplates: Record<string, Node[]> = { treasury: ["markets", "measure", "preview"], listing: ["markets", "preview"], risk: ["simulate", "preview"] };

export function Studio() {
  const [workflow, setWorkflow] = useState<Node[]>(["markets", "preview"]);
  const [selected, setSelected] = useState<Node>("simulate");
  const [ready, setReady] = useState(false);
  const [outcomes, setOutcomes] = useState<Outcome[]>([]);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState("");
  const [imported, setImported] = useState<{ title: string; description: string; chain: string } | null>(null);

  useEffect(() => {
    const template = new URLSearchParams(location.search).get("template");
    if (template) {
      const controller = new AbortController();
      void fetch("/api/workspace/teams?" + new URLSearchParams({ template }), { signal: controller.signal, cache: "no-store" })
        .then(async response => {
          const data = await response.json();
          if (!response.ok) throw new Error(data.error ?? "Template is unavailable.");
          const item = data.template;
          if (!Object.hasOwn(teamTemplates, item.kind)) throw new Error("This template has no runnable preview.");
          setImported(item);
          setWorkflow(teamTemplates[item.kind]);
          setStatus("Template loaded with example inputs for a read-only run.");
        }).catch(error => { if (!controller.signal.aborted) setStatus(error.message); })
        .finally(() => { if (!controller.signal.aborted) setReady(true); });
      return () => controller.abort();
    }
    try {
      const saved: unknown = JSON.parse(localStorage.getItem("arcadian:workflow") ?? "null");
      if (Array.isArray(saved) && saved.length <= 12 && saved.every(item => stepKeys.includes(item))) setWorkflow(saved);
    } catch {
      setStatus("Saved workflow could not be loaded.");
    }
    setReady(true);
  }, []);

  function save(next: Node[]) {
    setWorkflow(next);
    setOutcomes([]);
    try {
      localStorage.setItem("arcadian:workflow", JSON.stringify(next));
      setStatus("");
    } catch {
      setStatus("Changes could not be saved in this browser.");
    }
  }

  async function run() {
    setBusy(true);
    setStatus("");
    setOutcomes([]);
    try {
      for (const key of workflow) {
        const node = nodes[key];
        const response = await fetch(node.path, { method: node.method,
          ...("body" in node ? { headers: { "Content-Type": "application/json" }, body: JSON.stringify(node.body) } : {}) });
        const body = await response.json();
        setOutcomes(existing => [...existing, { name: node.label, status: response.status, body }]);
        if (!response.ok) {
          setStatus(`Stopped at ${node.label} after HTTP ${response.status}.`);
          return;
        }
      }
      setStatus("Workflow complete.");
    } catch {
      setStatus("Workflow stopped because a source could not be reached.");
    } finally {
      setBusy(false);
    }
  }

  return <div className="arc-columns">
    <section className="arc-card arc-pad"><h2>{imported?.title ?? "Workflow steps"}</h2>
      <p>{imported ? imported.description : "Compose repeatable read-only requests and inspect each response. Failed steps stop the run."}</p>
      {imported && <p>Proposal network: {imported.chain}. Studio uses its Base example inputs; open Trade Desk to enter your own trade.</p>}
      <div className="arc-inline arc-spacer"><select aria-label="Step to add" value={selected} onChange={event => setSelected(event.target.value as Node)}>
        {stepKeys.map(key => <option key={key} value={key}>{nodes[key].label}</option>)}</select>
        <button className="arc-secondary" disabled={busy || !ready || workflow.length >= 12} onClick={() => save([...workflow, selected])}><Icon name="plus" size={15}/> Add step</button></div>
      <ol className="arc-records" style={{ listStyle: "none" }}>{workflow.map((key, index) => <li className="arc-record" key={index}>
        <div><strong>{index + 1}. {nodes[key].label}</strong><small>{nodes[key].method} {nodes[key].path}</small></div>
        <div className="arc-inline">{index > 0 && <button className="arc-secondary" disabled={busy} onClick={() => {
          const next = [...workflow];
          [next[index - 1], next[index]] = [next[index], next[index - 1]];
          save(next);
        }}>Move up</button>}<button className="arc-icon" aria-label={`Remove step ${index + 1}`} disabled={busy} onClick={() => save(workflow.filter((_, position) => position !== index))}><Icon name="close" size={16}/></button></div>
      </li>)}</ol>
      <button className="arc-primary" disabled={busy || !ready || !workflow.length} onClick={() => void run()}>{busy ? "Running…" : "Run workflow"}</button>
    </section>
    <section className="arc-card arc-pad"><h2>Run output</h2><p role="status">{status || (busy ? "Waiting for step responses…" : "Run the workflow to inspect each response.")}</p>
      {outcomes.map((outcome, index) => <details className="arc-spacer" key={index}><summary>{outcome.name} · HTTP {outcome.status}</summary>
        <pre className="arc-output" style={{ maxHeight: 360 }}>{JSON.stringify(outcome.body, null, 2)}</pre></details>)}</section>
  </div>;
}

const publicEndpoints = [
  ["GET", "/v1/markets", "Market snapshot and chronological TVL"],
  ["GET", "/v1/yields", "Tracked yield pools"],
  ["GET", "/v1/assets", "Assets and pools by network"],
  ["GET", "/v1/providers", "Telegraph catalog metadata"],
  ["POST", "/v1/research/query", "Structured or natural-language research"],
  ["POST", "/v1/risk/assess", "Transparent pool risk assessment"],
  ["POST", "/v1/trades/simulate", "Base execution quote"],
  ["POST", "/v1/trades/review", "Preview or make an operator-authorized paid review"],
  ["GET", "/v1/reviews", "Operator-authenticated review and spending journal"],
  ["POST", "/v1/memos/verify", "Verify a signed decision memo"],
] as const;

export function DeveloperPanel({ agents }: { agents: boolean }) {
  return <>
    <div className="arc-columns"><section className="arc-card arc-pad"><h2>{agents ? "Operator-backed agent calls" : "API quickstart"}</h2>
      <p>Start with a preview. A paid request requires an operator credential, request UUID and explicit maximum spend. The server applies the daily budget and journals authorizations for recovery.</p>
      <pre className="arc-output">{`curl -X POST http://localhost:3000/v1/trades/review \\\n  -H 'Content-Type: application/json' \\\n  -d '{"preview":true,"maximumSpendUsdc":"0.05","subject":{"chain":"Base","tokenAddress":"${BASE_WETH}","notionalUsd":1000}}'`}</pre>
      <div className="arc-inline arc-spacer"><a href="/v1/openapi.json" className="arc-secondary">OpenAPI</a><a href="/sdk/arcadian.ts" className="arc-secondary">TypeScript SDK</a><a href="/sdk/arcadian.py" className="arc-secondary">Python SDK</a><a href="/sdk/mcp.py" className="arc-secondary">MCP adapter</a></div>
    </section><section className="arc-card arc-pad"><h2>Review lifecycle</h2><ol className="arc-list arc-spacer">
      <li>Preview the requested checks and maximum spend.</li><li>Keep a stable UUID for each authorized review.</li>
      <li>Recover any interrupted authorization through reconciliation.</li><li>Verify the resulting signed evidence and payment records.</li>
      </ol><Link className="arc-secondary arc-spacer" href="/history">Open decision history <Icon name="arrow" size={15}/></Link></section></div>
    <section className="arc-card arc-opportunities"><div className="arc-card-heading"><h2>API routes</h2></div><div className="arc-table-scroll"><table><thead><tr><th>Method</th><th>Path</th><th>Purpose</th></tr></thead>
      <tbody>{publicEndpoints.map(([method, path, help]) => <tr key={path}><td>{method}</td><td><code>{path}</code></td><td>{help}</td></tr>)}</tbody></table></div></section>
  </>;
}
