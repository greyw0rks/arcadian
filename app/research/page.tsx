import { Shell } from "../workspace/shell";
import { ResearchPanel } from "../workspace/research-panel";

export default function ResearchPage() {
  return <Shell view="research"><div className="arc-page-heading"><div><h1>Research</h1><p>Explore DeFi protocols, compare opportunities and inspect how each risk score was assembled.</p></div></div><ResearchPanel/></Shell>;
}
