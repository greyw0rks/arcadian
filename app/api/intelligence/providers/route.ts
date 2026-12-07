import { unstable_cache } from "next/cache";
import { NextResponse } from "next/server";
import { TRADE_INTENTS } from "@/agent/policy";

const catalogue = "https://devnode.telegraphprotocol.com/api/miners";
const covered = new Set<string>([...TRADE_INTENTS.map(intent => intent + "_GENERAL"), "TVL_LOOKUP_GENERAL", "CRYPTO_YIELD_RATE_GENERAL"]);

const readCatalog = unstable_cache(async () => {
  const response = await fetch(catalogue, { redirect: "error", signal: AbortSignal.timeout(7000), cache: "no-store" });
  if (!response.ok) throw new Error("Catalog unavailable");
  const data: unknown = await response.json();
  if (!Array.isArray(data)) throw new Error("Invalid catalog");
  const providers = (data as unknown[]).flatMap(value => {
    if (!value || typeof value !== "object") return [];
    const row = value as Record<string, unknown>;
    if (typeof row.slug !== "string" || !Array.isArray(row.supported_intents)) return [];
    const intents = row.supported_intents.filter((intent: unknown) => typeof intent === "string" && covered.has(intent));
    if (!intents.length) return [];
    return [{ id: String(row.id), slug: row.slug, intents,
      description: typeof row.description === "string" ? row.description.slice(0, 400) : "",
      status: typeof row.activation_status === "string" ? row.activation_status : "unknown" }];
  }).sort((a, b) => Number(b.slug.startsWith("arcadian-")) - Number(a.slug.startsWith("arcadian-")) ||
    Number(b.status === "active") - Number(a.status === "active") || a.slug.localeCompare(b.slug)).slice(0, 150);
  return { source: catalogue, providers, intents: [...covered] };
}, ["arcadian-provider-catalog"], { revalidate: 300 });

export async function GET() {
  try {
    return NextResponse.json(await readCatalog());
  } catch {
    return NextResponse.json({ error: "The Telegraph public provider catalog is unavailable." }, { status: 502 });
  }
}
