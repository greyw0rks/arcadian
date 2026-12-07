import { Shell } from "@/app/workspace/shell";
import { TeamPanel } from "@/app/workspace/team-panel";

export default function MarketplacePage() {
  return <Shell view="marketplace"><div className="arc-page-heading"><div><h1>Workflow marketplace</h1><p>Browse and reuse review workflows published by your teams.</p></div></div><TeamPanel catalogue/></Shell>;
}
