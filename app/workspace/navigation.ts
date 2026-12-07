export const groups = [
  { label: "Workspace", pages: [["terminal", "Terminal", "grid"], ["markets", "Markets", "chart"], ["research", "Research", "search"], ["watchlist", "Watchlist", "star"], ["brief", "Intelligence Brief", "file"]] },
  { label: "Decision", pages: [["risk", "Risk Engine", "shield"], ["desk", "Trade Desk", "crosshair"], ["simulation", "Simulation", "sliders"], ["listings", "Listings", "list"]] },
  { label: "Capital", pages: [["portfolio", "Portfolio", "wallet"], ["treasury", "Treasury", "bank"], ["monitor", "Monitoring", "pulse"]] },
  { label: "Intelligence", pages: [["intelligence", "Requests & Spending", "radio"], ["providers", "Providers", "box"], ["evaluate", "Evaluators", "check"]] },
  { label: "Automation", pages: [["agents", "Agents", "cpu"], ["studio", "Workflow Studio", "workflow"], ["developers", "Developers", "code"], ["marketplace", "Workflow Marketplace", "box"]] },
  { label: "Evidence", pages: [["history", "Decision History", "clock"], ["verify", "Memo Verifier", "badge"], ["settings", "Settings", "settings"], ["teams", "Team workspaces", "bank"]] },
] as const;

export const pages = groups.flatMap(group => [...group.pages]);
export type View = typeof pages[number][0];
export function href(view: string) { return view === "terminal" ? "/" : "/" + view; }
