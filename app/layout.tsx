import type { Metadata } from "next";
import "./globals.css";
import "./workspace/workspace.css";

export const metadata: Metadata = {
  title: { default: "Arcadian — Capital Intelligence Terminal", template: "%s · Arcadian" },
  description: "Research DeFi markets, evaluate execution and inspect the evidence behind on-chain capital decisions.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return <html lang="en"><body>{children}</body></html>;
}
