import { Shell } from "@/app/workspace/shell";
import { TeamPanel } from "@/app/workspace/team-panel";

export default function TeamPage() {
  return <Shell view="teams"><div className="arc-page-heading"><div><h1>Team workspaces</h1><p>Manage wallet-based roles, institutional proposals and approvals.</p></div></div><TeamPanel/></Shell>;
}
