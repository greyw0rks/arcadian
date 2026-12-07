import Link from "next/link";
import { Icon, Mark } from "../workspace/workspace-icon";

const features = [
  { title: "Research beyond APY", body: "Compare pools, yield sources and the evidence behind risk scores.", link: "/research", icon: "search", tone: "mint" },
  { title: "Verify before trading", body: "Plan intelligence checks and compare block-pinned execution quotes.", link: "/desk", icon: "shield", tone: "peach" },
  { title: "Intelligence for agents", body: "Give agents structured access to research, simulation and review previews.", link: "/developers", icon: "code", tone: "onyx" },
  { title: "Evidence behind every decision", body: "Inspect memo signatures, source records, payment receipts and settlement.", link: "/verify", icon: "file", tone: "lavender" },
];

const questions = [
  ["What can I use without a wallet?", "Browse markets, research yields, simulate supported trades, preview Trade Desk requests and verify signed memos. Paid reviews require operator access."],
  ["How is executable depth different from TVL?", "TVL measures value held in a pool. Arcadian’s simulator queries supported pools at a pinned block to estimate output, price impact and slippage for a specific trade size."],
  ["Does Arcadian execute trades?", "Arcadian returns quotes and evidence-backed assessments. The operator decides whether to execute and signs any trade separately."],
];

export default function About() {
  return <div className="arc-landing">
    <header className="arc-landing-header">
      <Link className="arc-brand" href="/about"><Mark/> Arcadian</Link>
      <nav aria-label="Product"><a href="#product">Product</a><a href="#workflow">How it works</a><Link href="/developers">Developers</Link></nav>
      <Link className="arc-primary" href="/">Launch Arcadian <Icon name="external" size={16}/></Link>
    </header>
    <main>
      <section className="arc-hero">
        <div className="arc-hero-copy">
          <h1>Know before<br/>you deploy.</h1>
          <p>Research opportunities, investigate risks and make evidence-backed on-chain financial decisions.</p>
          <div className="arc-inline"><Link className="arc-primary" href="/">Launch Arcadian <Icon name="arrow" size={16}/></Link><Link className="arc-secondary" href="/desk">Explore Trade Desk</Link></div>
        </div>
        <div className="arc-preview" role="group" aria-label="Illustrative Arcadian dashboard">
          <div className="arc-preview-rail" aria-hidden="true"><Mark/><Icon name="grid"/><Icon name="search"/><Icon name="chart"/><Icon name="wallet"/><Icon name="shield"/></div>
          <div className="arc-preview-main">
            <header><div><small>Illustrative workspace</small><h2>Capital overview</h2></div><span className="arc-avatar">P</span></header>
            <div className="arc-preview-grid">
              <div className="arc-preview-panel"><h3>Capital intelligence</h3><div className="arc-preview-tiles">
                <div><Icon name="wallet"/><span>Portfolio value</span><strong>$124,820</strong></div>
                <div><Icon name="shield"/><span>Risk alerts</span><strong>2</strong></div>
                <div><Icon name="trend"/><span>Tracked yield</span><strong>6.42%</strong></div>
                <div><Icon name="radio"/><span>Intelligence</span><strong>Configured</strong></div>
              </div></div>
              <div className="arc-preview-panel arc-preview-decision"><Icon name="shield" size={26}/><h3>Decision pending</h3><p>Review evidence for the proposed USDC → WETH trade.</p>
                <ul><li><Icon name="check" size={16}/> Pool quote observed</li><li><Icon name="clock" size={16}/> Contract evidence pending</li></ul>
                <Link href="/desk">Explore the Trade Desk <Icon name="external" size={14}/></Link>
              </div>
            </div>
          </div>
        </div>
      </section>
      <section id="product" className="arc-product">
        <h2>Intelligence for each decision.</h2>
        <div className="arc-feature-grid">{features.map(item => <Link className="arc-feature" data-tone={item.tone} key={item.title} href={item.link}>
          <span className="arc-feature-icon"><Icon name={item.icon} size={25}/></span><div><h3>{item.title}</h3><p>{item.body}</p></div><Icon name="external" size={21}/>
        </Link>)}</div>
      </section>
      <section id="workflow" className="arc-workflow">
        <h2>From opportunity to decision.</h2>
        <ol>{[["Discover", "/research"], ["Investigate", "/desk"], ["Simulate", "/simulation"], ["Decide", "/desk"], ["Verify", "/verify"]].map(([title, path], index) =>
          <li key={title}><Link href={path}><span>{"0" + (index + 1)}</span><strong>{title}</strong><Icon name="external" size={16}/></Link></li>
        )}</ol>
      </section>
      <section className="arc-faq"><h2>Frequently asked questions</h2><div>{questions.map(([question, answer]) =>
        <details key={question}><summary>{question}<Icon name="chevron" size={18}/></summary><p>{answer}</p></details>
      )}</div></section>
      <section className="arc-final-cta"><h2>Start with your next decision.</h2><Link className="arc-secondary" href="/">Launch Arcadian <Icon name="arrow" size={17}/></Link></section>
    </main>
    <footer className="arc-landing-footer"><Link className="arc-brand" href="/about"><Mark/> Arcadian</Link><Link href="/">Terminal</Link><Link href="/developers">Developers</Link></footer>
  </div>;
}
