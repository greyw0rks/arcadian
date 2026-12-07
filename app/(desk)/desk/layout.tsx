import type { Metadata } from "next";
import { Shell } from "@/app/workspace/shell";

export const metadata: Metadata = {
  title: "Trade Desk",
  description: "Inspect a proposed DeFi trade using intelligence purchased through Telegraph, with its evidence and spending ledger attached.",
};

export default function DeskLayout({ children }: { children: React.ReactNode }) {
  return <Shell view="desk">{children}</Shell>;
}
