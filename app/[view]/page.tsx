import { notFound } from "next/navigation";
import { pages, type View } from "../workspace/navigation";
import { Shell } from "../workspace/shell";
import { WorkspacePage } from "../workspace/dashboard";
import { SimulationPanel } from "../workspace/simulation-panel";
import { OperatorMonitor } from "../workspace/operator-monitor";
import { ResearchPanel } from "../workspace/research-panel";
import { Monitor, Positions, Settings, Watchlist } from "../workspace/personal";
import { Evaluation, Listings, Providers, ReviewJournal } from "../workspace/intelligence";
import { DeveloperPanel, Studio } from "../workspace/studio";
import quality from "@/evaluation/liquidity-depth/quality-report.json";
import impact from "@/evaluation/liquidity-depth/mission-impact.json";

export const dynamicParams = false;
export function generateStaticParams() {
  return pages.filter(([view]) => !["terminal", "research", "desk", "verify", "teams", "marketplace"].includes(view)).map(([view]) => ({ view }));
}

const description: Partial<Record<View, string>> = {
  risk: "Inspect the factors behind pool-level risk assessments.",
  simulation: "Compare trade-size-specific execution quotes and slippage limits at a pinned block.",
  watchlist: "Keep asset and network pairs close to your research.",
  portfolio: "Record capital exposure and review network concentration.",
  treasury: "Review treasury exposure against a network concentration policy.",
  monitor: "Track sourced TVL observations and detect threshold crossings.",
  listings: "Scope the evidence needed before considering an exchange listing.",
  intelligence: "Inspect Telegraph requests, provider results and recorded authorizations.",
  history: "Review previous decisions and their recorded intelligence spending.",
  providers: "Review measurement services and advertised Telegraph intent coverage.",
  evaluate: "Inspect benchmark material and liquidity-policy validation results.",
  agents: "Integrate an agent with research, simulation and operator-authorized reviews.",
  studio: "Compose and test read-only intelligence workflows.",
  developers: "Integrate Arcadian’s research, execution quotes and decision evidence.",
  settings: "Configure preferences for your guest workspace.",
};

export default async function Page({ params }: { params: Promise<{ view: string }> }) {
  const { view } = await params;
  const active = pages.find(([key]) => key === view);
  if (!active) notFound();
  const [key, title] = active;
  if (key === "markets" || key === "brief") return <WorkspacePage view={key} />;

  const content = {
    risk: <ResearchPanel risk/>, simulation: <SimulationPanel/>, watchlist: <Watchlist/>, portfolio: <Positions treasury={false}/>,
    treasury: <Positions treasury/>, monitor: <><Monitor/><OperatorMonitor/></>, listings: <Listings/>, intelligence: <ReviewJournal requests/>,
    history: <ReviewJournal requests={false}/>, providers: <Providers/>, evaluate: <Evaluation report={{
      rows: quality.gate.n, gate: quality.gate.ok ? "Passed" : "Failed", scenarios: `${impact.passed}/${impact.total}`, sha256: quality.dataset_sha256,
    }}/>,
    agents: <DeveloperPanel agents/>, developers: <DeveloperPanel agents={false}/>, studio: <Studio/>, settings: <Settings/>,
  };
  if (!(key in content)) notFound();
  return <Shell view={key}><div className="arc-page-heading"><div><h1>{title}</h1><p>{description[key]}</p></div></div>
    {content[key as keyof typeof content]}</Shell>;
}
