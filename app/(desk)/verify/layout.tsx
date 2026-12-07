import type { Metadata } from "next";
import { Shell } from "@/app/workspace/shell";

export const metadata: Metadata = {
  title: "Memo Verifier",
  description: "Verify Arcadian decision memos, signatures and available settlement evidence.",
};

export default function VerifyLayout({ children }: { children: React.ReactNode }) {
  return <Shell view="verify">{children}</Shell>;
}
