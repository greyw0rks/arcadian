"use client";

import Link from "next/link";
import { useEffect, useId, useRef, useState } from "react";
import type { MarketSnapshot } from "@/lib/markets";
import { MARKET_NETWORKS, type MarketNetwork } from "@/lib/market-networks";
import { Icon } from "./workspace-icon";
import { Shell } from "./shell";
import { MonitorCalendar, type CalendarEntry } from "./monitor-calendar";
import { count, day, label, percent, usd } from "./format";

type DeskStatus = { state: string; network?: { name: string; testnet: boolean } };
const ranges = [7, 30, 90, 365] as const;

function MarketChart({ snapshot, pending }: { snapshot: MarketSnapshot | null; pending: boolean }) {
  const [range, setRange] = useState<number>(30);
  const [active, setActive] = useState<number | null>(null);
  const [compact, setCompact] = useState(false);
  useEffect(() => {
    const media = matchMedia("(max-width: 520px)");
    function update() { setCompact(media.matches); }
    update();
    media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }, []);
  const expanded = useRef<HTMLDialogElement>(null);
  const points = (snapshot?.history ?? []).slice(-range);
  const first = points[0];
  const last = points.at(-1);
  const change = first && last && first.tvl > 0 ? (last.tvl / first.tvl - 1) * 100 : null;
  const lineId = useId();

  function plot(large: boolean) {
    if (points.length < 2) return <div className="arc-plot-empty" role="status">{pending ? "Loading DeFi TVL history…" : "DeFi TVL history is unavailable."}</div>;
    const rawMin = Math.min(...points.map(point => point.tvl));
    const rawMax = Math.max(...points.map(point => point.tvl));
    const spread = Math.max(rawMax - rawMin, rawMax * .025, 1);
    const min = Math.max(0, rawMin - spread * .15);
    const max = rawMax + spread * .15;
    const selected = active === null ? null : points[active];
    const width = compact ? 365 : 760;
    const left = compact ? 61 : 64;
    const right = width - 16;
    const tickCount = compact ? 3 : 5;
    const x = (index: number) => left + index / (points.length - 1) * (right - left);
    const y = (value: number) => 16 + (max - value) / (max - min) * 151;
    const coords = points.map((point, index) => `${x(index)},${y(point.tvl)}`);
    const ticks = [...new Set(Array.from({ length: tickCount + 1 }, (_, index) => Math.round(index * (points.length - 1) / tickCount)))];
    const fillId = lineId + (large ? "-large" : "");
    return <div className="arc-plot">
      {selected && <div className="arc-plot-tooltip">{day(selected.date)} <strong>{usd(selected.tvl, true)}</strong></div>}
      <svg viewBox={["0", "0", width, "200"].join(" ")} role="img" aria-label={`DeFi TVL from ${day(first.date)} to ${day(last!.date)}. Ending value ${usd(last!.tvl, true)}.`}
        onPointerLeave={() => setActive(null)} onPointerMove={event => {
          const box = event.currentTarget.getBoundingClientRect();
          const ratio = Math.min(1, Math.max(0, ((event.clientX - box.left) * width / box.width - left) / (right - left)));
          setActive(Math.round(ratio * (points.length - 1)));
        }}>
        <defs><linearGradient id={fillId} x1="0" x2="0" y1="0" y2="1" gradientUnits="objectBoundingBox"><stop stopColor="var(--accent)" stopOpacity=".24"/><stop offset="1" stopColor="var(--accent)" stopOpacity=".015"/></linearGradient></defs>
        {[0, 1, 2, 3, 4].map(index => {
          const yy = 16 + index * 37.75;
          return <g key={index}><line x1={left} x2={right} y1={yy} y2={yy} className="arc-grid-line"/>
            <text x="0" y={yy + 4}>{usd(max - index * (max - min) / 4, true)}</text></g>;
        })}
        {ticks.map(index => <g key={index}><line x1={x(index)} x2={x(index)} y1="16" y2="167" className="arc-grid-line dotted"/>
          <text textAnchor={index === 0 ? "start" : index === points.length - 1 ? "end" : "middle"} x={x(index)} y="191">{day(points[index].date)}</text></g>)}
        <polygon points={[left + ",167", ...coords, right + ",167"].join(" ")} fill={`url(#${fillId})`}/>
        <polyline points={coords.join(" ")} fill="none" stroke="var(--accent)" strokeWidth="2.4" strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke"/>
        <circle cx={x(points.length - 1)} cy={y(last!.tvl)} r="3.5" fill="var(--accent)"/>
        {selected && active !== null && <g><line x1={x(active)} x2={x(active)} y1="16" y2="167" stroke="var(--subtle)" strokeDasharray="3 4"/><circle cx={x(active)} cy={y(selected.tvl)} r="4" fill="var(--accent)"/></g>}
      </svg>
      <details className="arc-chart-data"><summary>View chart data</summary><div><table><thead><tr><th>Date (UTC)</th><th>TVL</th></tr></thead><tbody>{points.map(point => <tr key={point.date}><td>{new Date(point.date * 1000).toISOString().slice(0, 10)}</td><td>{usd(point.tvl)}</td></tr>)}</tbody></table></div></details>
    </div>;
  }
  return <section className="arc-card arc-market-card">
    <div className="arc-card-heading"><div><h2>Market overview</h2><p>DeFi total value locked · {snapshot?.network ?? "Selected networks"}</p></div>
      <button className="arc-icon" aria-label="Expand market chart" onClick={() => expanded.current?.showModal()}><Icon name="expand" size={16}/></button></div>
    <div className="arc-market-top"><div><strong className="arc-chart-value">{last ? usd(last.tvl, true) : "—"}</strong>{change !== null && <span className={`arc-chip ${change >= 0 ? "mint" : "red"}`}>{change >= 0 ? "+" : ""}{percent(change)} <span>/{range}D</span></span>}</div>
      <div className="arc-ranges" aria-label="Chart period">{ranges.map(item => <button key={item} aria-pressed={range === item} onClick={() => { setActive(null); setRange(item); }}>{item === 365 ? "1Y" : item + "D"}</button>)}</div>
    </div>
    {plot(false)}
    <dialog ref={expanded} className="arc-dialog wide"><form method="dialog"><button className="arc-icon" aria-label="Close chart"><Icon name="close"/></button></form><h2>DeFi total value locked</h2>{plot(true)}</dialog>
  </section>;
}

function Activity({ snapshot, desk }: { snapshot: MarketSnapshot | null; desk: DeskStatus | null }) {
  const items = [
    { icon: "pulse", tone: "mint", title: snapshot?.latest ? "Market snapshot available" : "Market snapshot pending", body: snapshot?.latest ? "DefiLlama · " + day(snapshot.latest.date) + " UTC" : "Waiting for DefiLlama", link: "/markets" },
    { icon: "shield", tone: "decision", title: "Evidence required for clearance", body: "See the four checks that govern a trade decision.", link: "/desk" },
    { icon: "radio", tone: "violet", title: desk?.state === "configured" ? "Telegraph payment configured" : "Telegraph operator setup", body: desk?.network ? desk.network.name + (desk.network.testnet ? " · Testnet" : " · Mainnet") : "Review operator readiness", link: "/intelligence" },
    { icon: "badge", tone: "blue", title: "Decision memo verifier", body: "Inspect signatures and settlement evidence.", link: "/verify" },
  ];
  return <section className="arc-card arc-feed"><div className="arc-card-heading"><div><h2>Intelligence feed</h2><p>Market data and evidence tools</p></div><span className="arc-square violet"><Icon name="radio" size={18}/></span></div>
    <div className="arc-feed-items">{items.map(item => <Link href={item.link} key={item.title} data-featured={item.tone === "decision"}>
      <span className={"arc-square " + item.tone}><Icon name={item.icon} size={18}/></span><span><strong>{item.title}</strong><small>{item.body}</small></span><Icon name="external" size={15}/></Link>)}</div>
    <Link className="arc-text-link" href="/intelligence">Open request explorer <Icon name="arrow" size={16}/></Link>
  </section>;
}

interface LocalCapital {
  total: number;
  positions: number;
  alerts: CalendarEntry[];
}
const emptyCapital: LocalCapital = { total: 0, positions: 0, alerts: [] };

function Capital({ capital, snapshot, desk }: { capital: LocalCapital; snapshot: MarketSnapshot | null; desk: DeskStatus | null }) {
  const topYield = snapshot?.opportunities.reduce<(typeof snapshot.opportunities)[number] | undefined>((best, item) => !best || item.apy > best.apy ? item : best, undefined);
  const items = [
    { title: "Portfolio value", value: usd(capital.total, true), note: capital.positions ? count(capital.positions) + " recorded positions" : "Add your first position", icon: "wallet", tone: "peach", link: "/portfolio" },
    { title: "Risk alerts", value: count(capital.alerts.length), note: capital.alerts.length ? "Recorded in this workspace" : "No recorded threshold alerts", icon: "shield", tone: "gray", link: "/monitor" },
    { title: "Top tracked yield", value: topYield ? percent(topYield.apy) : "—", note: topYield ? label(topYield.protocol) + " · " + topYield.asset : "Waiting for market data", icon: "trend", tone: "mint", link: "/markets#yield" },
    { title: "Intelligence", value: !desk ? "—" : desk.state === "configured" ? "Configured" : "Setup", note: desk?.network ? desk.network.name : "Telegraph payment rail", icon: "radio", tone: "lavender", link: "/intelligence" },
  ];
  return <section className="arc-card arc-capital">
    <div className="arc-card-heading"><div><h2>Capital intelligence</h2><p>Exposure, risk, yield and network readiness</p></div><Link className="arc-icon" aria-label="Open intelligence brief" href="/brief"><Icon name="file" size={19}/></Link></div>
    <div className="arc-bento">{items.map(item => <Link className="arc-bento-tile" key={item.title} href={item.link} data-tone={item.tone}>
      <span className="arc-bento-top"><span className="arc-bento-icon"><Icon name={item.icon} size={19}/></span><Icon name="external" size={18}/></span>
      <span className="arc-bento-content"><span>{item.title}</span><strong>{item.value}</strong><small>{item.note}</small></span>
    </Link>)}</div>
  </section>;
}

function Opportunities({ snapshot, expanded, pending }: { snapshot: MarketSnapshot | null; expanded: boolean; pending: boolean }) {
  const [filter, setFilter] = useState("");
  const [sort, setSort] = useState("tvl");
  const query = filter.trim().toLowerCase();
  const rows = (snapshot?.opportunities ?? []).filter(row => `${row.protocol} ${row.asset} ${row.chain}`.toLowerCase().includes(query))
    .sort((a, b) => sort === "apy" ? b.apy - a.apy : b.tvlUsd - a.tvlUsd).slice(0, expanded ? 40 : 6);
  return <section className="arc-card arc-opportunities">
    <div className="arc-card-heading"><div><h2>Top yield opportunities</h2><p>Tracked pools ranked by reported liquidity. APY includes rewards where reported.</p></div>
      {expanded ? <div className="arc-inline"><input aria-label="Filter pools" placeholder="Filter pools" value={filter} onChange={event => setFilter(event.target.value)}/><select aria-label="Sort pools" value={sort} onChange={event => setSort(event.target.value)}><option value="tvl">Sort by TVL</option><option value="apy">Sort by APY</option></select></div>
        : <Link className="arc-secondary" href="/markets#yield">Explore yields <Icon name="arrow" size={15}/></Link>}
    </div>
    <div className="arc-table-scroll" id="yield"><table><thead><tr><th>Protocol</th><th>Asset</th><th>Network</th><th>APY</th><th>Base APY</th><th>Pool TVL</th><th><span className="arc-sr">Research</span></th></tr></thead>
      <tbody>{rows.map((row, index) => <tr key={row.id}><td><div className="arc-protocol"><span className={`arc-protocol-logo tint-${index % 4}`}>{row.protocol[0]?.toUpperCase()}</span><strong>{label(row.protocol)}</strong></div></td><td>{row.asset}</td><td><span className="arc-network-chip">{row.chain}</span></td><td className="arc-pos">{percent(row.apy)}</td><td>{row.base === null ? "—" : percent(row.base)}</td><td>{usd(row.tvlUsd, true)}</td><td><Link className="arc-icon" aria-label={`Research ${row.protocol} ${row.asset}`} href={`/research?${new URLSearchParams({ chain: row.chain, asset: row.asset, pool: row.id })}`}><Icon name="external" size={16}/></Link></td></tr>)}
        {!rows.length && <tr><td colSpan={7} className="arc-empty">{pending ? "Loading yield pools…" : query ? "No tracked pools match this filter." : "Yield data is unavailable."}</td></tr>}</tbody></table></div>
  </section>;
}

export function WorkspacePage({ view }: { view: "terminal" | "markets" | "brief" }) {
  const [network, setNetwork] = useState<MarketNetwork>("All networks");
  const [snapshot, setSnapshot] = useState<MarketSnapshot | null>(null);
  const [desk, setDesk] = useState<DeskStatus | null>(null);
  const [attempt, retry] = useState(0);
  const [pending, setPending] = useState(true);
  const [failed, setFailed] = useState(false);
  const [capital, setCapital] = useState<LocalCapital>(emptyCapital);
  const [today, setToday] = useState("");

  useEffect(() => {
    if (view !== "terminal") return;
    setToday(new Date().toISOString().slice(0, 10));
    function readCapital() {
      try {
        const positions: unknown = JSON.parse(localStorage.getItem("arcadian:positions") ?? "[]");
        const monitor: unknown = JSON.parse(localStorage.getItem("arcadian:monitor") ?? "{}");
        const tracked = Array.isArray(positions) ? positions.filter(item => item && typeof item.usd === "number" && Number.isFinite(item.usd)) : [];
        const alerts = monitor && typeof monitor === "object" && "alerts" in monitor && Array.isArray(monitor.alerts) ? monitor.alerts : [];
        setCapital({ total: tracked.reduce((sum, item) => sum + item.usd, 0), positions: tracked.length,
          alerts: alerts.flatMap(item => typeof item?.at === "string" && /^\d{4}-\d{2}-\d{2}T/.test(item.at) && typeof item.network === "string"
            ? [{ date: item.at.slice(0, 10), title: item.network + " TVL threshold alert", href: "/monitor" }] : []) });
      } catch { /* Browser storage may be unavailable to a guest. */ }
    }
    readCapital();
    addEventListener("storage", readCapital);
    return () => removeEventListener("storage", readCapital);
  }, [view]);

  useEffect(() => {
    try {
      const preferences = JSON.parse(localStorage.getItem("arcadian:preferences") ?? "null");
      if (MARKET_NETWORKS.includes(preferences?.network)) setNetwork(preferences.network);
    } catch { /* A guest can start from the global view. */ }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    setPending(true);
    setFailed(false);
    fetch(`/api/markets?network=${encodeURIComponent(network)}`, { signal: controller.signal }).then(async response => {
      if (!response.ok) throw new Error("Market sources unavailable");
      setSnapshot(await response.json());
    }).catch(() => { if (!controller.signal.aborted) setFailed(true); }).finally(() => { if (!controller.signal.aborted) setPending(false); });
    return () => controller.abort();
  }, [network, attempt]);

  useEffect(() => {
    if (view !== "terminal") return;
    const controller = new AbortController();
    fetch("/api/desk", { signal: controller.signal }).then(response => response.json()).then(setDesk).catch(() => {});
    return () => controller.abort();
  }, [view]);

  const data = snapshot?.network === network ? snapshot : null;
  const metrics = [
    { title: "DeFi total value locked", value: data?.latest ? usd(data.latest.tvl, true) : "—", note: data?.latest ? `Observed ${day(data.latest.date)} UTC` : "DefiLlama snapshot", icon: "layers", tone: "mint" },
    { title: "Tracked protocols", value: data?.protocolCount ? count(data.protocolCount) : "—", note: "Across eligible yield pools", icon: "box", tone: "blue" },
    { title: "Tracked yield pools", value: data?.poolCount ? count(data.poolCount) : "—", note: "With reported liquidity and APY", icon: "trend", tone: "violet" },
    { title: "Tracked yield assets", value: data?.assetCount ? count(data.assetCount) : "—", note: "Symbols in the yield universe", icon: "coin", tone: "amber" },
  ];
  const calendarEntries = [...capital.alerts, ...(data?.latest ? [{
    date: new Date(data.latest.date * 1000).toISOString().slice(0, 10),
    title: "DefiLlama market snapshot",
    href: "/markets",
  }] : [])];
  return <Shell view={view} network={network} networks={MARKET_NETWORKS} onNetwork={value => setNetwork(value as MarketNetwork)}>
    <div className="arc-page-heading arc-overview-heading"><div>
      <h1>{view === "terminal" ? "Capital overview" : view === "markets" ? "Markets" : "Intelligence brief"}</h1>
      <p>{view === "terminal" ? "A clearer view of your capital, markets and decisions." : view === "markets" ? "Track DeFi liquidity, stablecoins and yield across supported networks." : "Market observations and open questions for your next capital decision."}</p></div>
      <div className="arc-actions"><button className="arc-secondary arc-refresh" onClick={() => retry(attempt + 1)} disabled={pending} aria-label="Refresh market data"><Icon name="refresh" size={17}/><span>Refresh</span></button>
      <Link className="arc-primary" href="/desk"><Icon name="plus" size={18}/> New trade review</Link></div>
    </div>
    {failed && <p className="arc-notice" role="status">Market data could not be refreshed. {data ? "The previous snapshot is displayed." : "Retry using Refresh."}</p>}
    {view === "markets" && <div className="arc-metrics">{metrics.map(item => <article className="arc-card arc-metric" key={item.title}><div><span>{item.title}</span><span className={`arc-square ${item.tone}`}><Icon name={item.icon} size={17}/></span></div><strong>{item.value}</strong><small>{item.note}</small></article>)}</div>}
    {view === "brief" && <section className="arc-card arc-pad"><h2>Observed</h2><p>{data?.latest ? `${data.network} DeFi TVL was ${usd(data.latest.tvl, true)} on ${day(data.latest.date)} UTC.` : "No source observation is currently available."}</p><h2>Needs investigation</h2><p>Pool TVL measures capital in a pool. Compare an executable quote and contract evidence before using it in a decision.</p></section>}
    {view === "terminal" ? <div className="arc-terminal-grid">
      <Capital capital={capital} snapshot={data} desk={desk}/>
      <Activity snapshot={data} desk={desk}/>
      <Opportunities snapshot={data} expanded={false} pending={pending}/>
      {today && <MonitorCalendar today={today} entries={calendarEntries}/>}
      <MarketChart snapshot={data} pending={pending}/>
    </div> : <div className="arc-main-grid full"><MarketChart snapshot={data} pending={pending}/></div>}
    {view === "markets" && <div className="arc-columns"><section className="arc-card arc-pad"><h2>Network TVL</h2><ul className="arc-list">{(data?.chains ?? []).slice(0, 7).map(row => <li key={row.name}><span>{row.name}</span><strong>{usd(row.tvl, true)}</strong></li>)}</ul>{!data?.chains.length && <p>Network readings are unavailable.</p>}</section>
      <section className="arc-card arc-pad"><h2>Global stablecoins</h2><ul className="arc-list">{(data?.stablecoins ?? []).slice(0, 7).map(row => <li key={row.symbol}><span>{row.symbol} <small>{row.name}</small></span><strong>${row.price.toFixed(4)}</strong><span>{usd(row.circulatingUsd, true)}</span></li>)}</ul>{!data?.stablecoins.length && <p>Stablecoin readings are unavailable.</p>}</section></div>}
    {view !== "terminal" && <Opportunities snapshot={data} expanded={view === "markets"} pending={pending}/>}
    <footer className="arc-foot"><span>Market data from <a href="https://defillama.com/">DefiLlama <Icon name="external" size={12}/></a></span><Link href="/about">About Arcadian</Link></footer>
  </Shell>;
}
