"use client";

import Link from "next/link";
import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import { TRADE_CHAINS } from "@/agent/policy";
import { Icon } from "./workspace-icon";
import { usd } from "./format";

interface Team { id: string; name: string; role: string; max_notional: number; required_approvals: number; policy_version: number }
interface Template { id: string; title: string; description: string; kind: string; chain: string; publisher?: string; source_version: number }
interface Proposal { id: string; title: string; kind: string; state: string; author: string; rationale: string; required_approvals: number; policy_version: number;
  subject: { chain: string; tokenAddress: string; notionalUsd: number }; votes: { wallet: string; vote: string }[] }
interface Details { team: Team; members: { wallet: string; role: string }[]; proposals: Proposal[]; templates: Template[];
  audit: { wallet: string; action: string; subject: string; at: string }[] }
interface Ethereum { request(input: { method: string; params?: unknown[] }): Promise<unknown> }
const short = (wallet: string) => wallet.slice(0, 8) + "…" + wallet.slice(-5);
const auth = "/api/workspace/auth";
const teamsPath = "/api/workspace/teams";

async function json<T>(url: string, options: RequestInit = {}): Promise<T> {
  const response = await fetch(url, { ...options, cache: "no-store" });
  const body = await response.json();
  if (!response.ok) throw new Error(body.error);
  return body;
}
const post = (data: object): RequestInit => ({ method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(data) });

export function TeamPanel({ catalogue = false }: { catalogue?: boolean }) {
  const [wallet, setWallet] = useState<string | null>(null);
  const [teams, setTeams] = useState<Team[]>([]);
  const [templates, setTemplates] = useState<Template[]>([]);
  const [active, setActive] = useState("");
  const [detail, setDetail] = useState<Details | null>(null);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState("");

  async function refresh(id = "") {
    const list = await json<{ teams: Team[]; templates: Template[] }>(teamsPath);
    setTeams(list.teams);
    setTemplates(list.templates);
    const next = list.teams.some(team => team.id === id) ? id : list.teams[0]?.id ?? "";
    setActive(next);
    setDetail(next ? await json<Details>(teamsPath + "?" + new URLSearchParams({ team: next })) : null);
  }

  useEffect(() => {
    void json<{ wallet: string | null }>(auth).then(data => {
      setWallet(data.wallet);
      if (data.wallet) return refresh();
    }).catch(error => setStatus(error.message));
  }, []);

  async function perform(work: () => Promise<void>, success?: string) {
    setBusy(true);
    setStatus("");
    try {
      await work();
      if (success) setStatus(success);
    } catch (error) { setStatus((error as Error).message); }
    finally { setBusy(false); }
  }

  async function login() {
    const ethereum = (window as Window & { ethereum?: Ethereum }).ethereum;
    if (!ethereum) throw new Error("Open this workspace in a browser with an EVM wallet.");
    const accounts = await ethereum.request({ method: "eth_requestAccounts" });
    const address = Array.isArray(accounts) ? accounts[0] : null;
    if (typeof address !== "string") throw new Error("The wallet did not share an account.");
    const chainId = Number(await ethereum.request({ method: "eth_chainId" }));
    const challenge = await json<{ nonce: string; message: string }>(auth, post({ action: "challenge", wallet: address, chainId }));
    const bytes = Array.from(new TextEncoder().encode(challenge.message), byte => byte.toString(16).padStart(2, "0")).join("");
    const signature = await ethereum.request({ method: "personal_sign", params: ["0x" + bytes, address] });
    const session = await json<{ wallet: string }>(auth, post({ action: "verify", nonce: challenge.nonce, signature }));
    setWallet(session.wallet);
    await refresh();
  }

  function submit(event: FormEvent<HTMLFormElement>, build: (fields: FormData) => object, message: string) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    void perform(async () => {
      const body = build(form);
      const result = await json<{ id: string }>(teamsPath, post({ team: active, ...body }));
      await refresh("action" in body && body.action === "create" ? result.id : active);
    }, message);
  }

  function templateCards(list: Template[]): ReactNode {
    return list.length ? list.map(item => <div className="arc-record" key={item.id}><div><strong>{item.title}</strong>
      <small>{item.publisher ? item.publisher + " · " : ""}{item.kind} · {item.chain} · Policy v{item.source_version}</small><p>{item.description}</p></div>
      <Link className="arc-secondary" href={"/studio?" + new URLSearchParams({ template: item.id })}>Open template <Icon name="arrow" size={15}/></Link></div>)
      : <p>Approved templates appear here after the team owner publishes them.</p>;
  }

  return <>
    <section className="arc-card arc-pad"><h2>{wallet ? "Wallet account" : "Sign in to a workspace"}</h2>
      <p>{wallet ? short(wallet) : "Connect an EVM wallet and sign a one-time sign-in message."}</p>
      <div className="arc-inline arc-spacer">{wallet ? <button className="arc-secondary" disabled={busy} onClick={() => void perform(async () => {
        await json(auth, { method: "DELETE" }); setWallet(null); setTeams([]); setTemplates([]); setDetail(null); setActive("");
      })}>Sign out</button> : <button className="arc-primary" disabled={busy} onClick={() => void perform(login)}><Icon name="wallet" size={17}/> Sign in with wallet</button>}
      {catalogue && <Link className="arc-secondary" href="/teams">Team workspaces</Link>}</div>
      <p role="status">{status}</p>
    </section>
    {wallet && (catalogue ? <section className="arc-card arc-pad arc-spacer"><h2>Available templates</h2><p>Workflows published by the teams you belong to.</p>
      <div className="arc-records">{templateCards(templates)}</div></section> : <>
      <div className="arc-columns arc-spacer">
        <section className="arc-card arc-pad"><h2>Choose a team</h2>
          {teams.length ? <form className="arc-form"><label>Team<select value={active} disabled={busy} onChange={event => { const value = event.target.value; void perform(() => refresh(value)); }}>
            {teams.map(team => <option key={team.id} value={team.id}>{team.name} · {team.role}</option>)}</select></label></form> : <p>Create a team or ask an owner to add your wallet.</p>}
          <Link href="/marketplace" className="arc-secondary arc-spacer">Workflow marketplace</Link>
        </section>
        <section className="arc-card arc-pad"><h2>Create team</h2><form className="arc-form" onSubmit={event => submit(event, form => ({ action: "create", name: form.get("name") }), "Team created.")}>
          <label>Team name<input name="name" required minLength={2} maxLength={60}/></label><button className="arc-primary" disabled={busy}>Create team</button></form></section>
      </div>
      {detail && <>
        <div className="arc-columns">
          <section className="arc-card arc-pad"><h2>Membership</h2>
            <ul className="arc-list arc-spacer">{detail.members.map(member => <li key={member.wallet}><code title={member.wallet}>{short(member.wallet)}</code><strong>{member.role}</strong></li>)}</ul>
            {detail.team.role === "owner" && <form className="arc-form" onSubmit={event => submit(event, form => ({ action: "member", wallet: form.get("wallet"), role: form.get("role") }), "Team membership updated.")}>
              <label>Member wallet<input name="wallet" required pattern="0x[0-9a-fA-F]{40}"/></label>
              <label>Role<select name="role"><option value="analyst">Analyst</option><option value="approver">Approver</option><option value="remove">Remove access</option></select></label>
              <button className="arc-secondary" disabled={busy}>Update membership</button></form>}
          </section>
          <section className="arc-card arc-pad"><h2>Institutional policy</h2><p>Version {detail.team.policy_version} · {usd(detail.team.max_notional)} maximum notional · {detail.team.required_approvals} independent approvals</p>
            {detail.team.role === "owner" && <form key={detail.team.id + ":" + detail.team.policy_version} className="arc-form" onSubmit={event => submit(event, form => ({ action: "policy", maxNotional: Number(form.get("max")), requiredApprovals: Number(form.get("approvals")) }), "Policy updated. Pending proposals from earlier versions need to be filed again.")}>
              <label>Maximum proposal notional (USD)<input name="max" type="number" min="100" max="100000000" defaultValue={detail.team.max_notional} required/></label>
              <label>Required independent approvals<input name="approvals" type="number" min="1" max="5" defaultValue={detail.team.required_approvals} required/></label>
              <button className="arc-secondary" disabled={busy}>Save policy</button></form>}
          </section>
        </div>
        <div className="arc-columns">
          <section className="arc-card arc-pad"><h2>Open a proposal</h2>
            <form className="arc-form" onSubmit={event => submit(event, form => ({ action: "propose", title: form.get("title"), kind: form.get("kind"), rationale: form.get("rationale"),
              subject: { tokenAddress: form.get("asset"), chain: form.get("chain"), notionalUsd: Number(form.get("amount")) } }), "Proposal filed.")}>
              <label>Proposal title<input name="title" minLength={3} maxLength={90} required/></label>
              <label>Workflow<select name="kind"><option value="treasury">Treasury allocation</option><option value="listing">Listing diligence</option><option value="risk">Risk review</option></select></label>
              <label>Token address<input name="asset" required pattern="0x[0-9a-fA-F]{40}"/></label>
              <div className="arc-form-row"><label>Trading chain<select name="chain">{TRADE_CHAINS.map(chain => <option key={chain.id}>{chain.name}</option>)}</select></label>
                <label>Proposed notional (USD)<input name="amount" type="number" min=".01" step=".01" max={detail.team.max_notional} required/></label></div>
              <label>Decision rationale<textarea name="rationale" minLength={10} maxLength={2000} rows={3} required/></label>
              <button className="arc-primary" disabled={busy}>File proposal</button>
            </form></section>
          <section className="arc-card arc-pad"><h2>Approval queue</h2>
            {!detail.proposals.length && <p>Filed proposals and recorded votes appear here.</p>}
            {detail.proposals.map(proposal => {
              const stale = proposal.policy_version !== detail.team.policy_version;
              const canVote = !stale && proposal.state === "pending" && wallet !== proposal.author && detail.team.role !== "analyst" && !proposal.votes.some(vote => vote.wallet === wallet);
              return <details key={proposal.id} className="arc-card arc-pad arc-spacer arc-disclosure"><summary>{proposal.title} · {proposal.state === "pending" && stale ? "Superseded policy" : proposal.state}</summary>
                <p>{proposal.subject.chain} · {usd(proposal.subject.notionalUsd)} · Policy v{proposal.policy_version}</p><p>{proposal.rationale}</p>
                <p>{proposal.votes.filter(vote => vote.vote === "approve").length}/{proposal.required_approvals} approvals recorded.</p>
                <div className="arc-inline arc-spacer"><Link className="arc-secondary" href={"/desk?" + new URLSearchParams({ chain: proposal.subject.chain, token: proposal.subject.tokenAddress, notional: String(proposal.subject.notionalUsd) })}>Open Trade Desk</Link>
                  {canVote && ["approve", "reject"].map(vote => <button className="arc-secondary" disabled={busy} key={vote} onClick={() => void perform(async () => {
                    await json(teamsPath, post({ action: "vote", team: active, proposal: proposal.id, vote })); await refresh(active);
                  }, "Vote recorded.")}>{vote === "approve" ? "Approve" : "Reject"}</button>)}</div>
                {proposal.state === "approved" && !stale && detail.team.role === "owner" && !detail.templates.some(template => "source_proposal" in template && template.source_proposal === proposal.id) &&
                  <form className="arc-form" onSubmit={event => submit(event, form => ({ action: "publish", proposal: proposal.id, title: form.get("title"), description: form.get("description") }), "Template published to your team marketplace.")}>
                    <label>Template title<input name="title" defaultValue={proposal.title} minLength={3} maxLength={90} required/></label>
                    <label>Reusable instructions<textarea name="description" minLength={10} maxLength={1000} rows={2} required/></label><button className="arc-secondary" disabled={busy}>Publish team template</button></form>}
              </details>;
            })}
          </section>
        </div>
        <section className="arc-card arc-pad"><h2>Team audit log</h2>
          <ul className="arc-list arc-spacer">{detail.audit.map((row, index) => <li key={index}><span>{row.action.replaceAll("_", " ")} · {short(row.wallet)}</span><time dateTime={row.at}>{row.at.slice(0, 10)}</time></li>)}</ul>
        </section>
      </>}
    </>)}
  </>;
}
