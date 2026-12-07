import { NextResponse } from "next/server";
import { quoteInput, simulateTrade } from "@/lib/simulation";

export const maxDuration = 60;

export async function POST(request: Request) {
  let input;
  try {
    const raw = await request.text();
    if (raw.length > 2048) return NextResponse.json({ error: "Request exceeds 2 KB." }, { status: 413 });
    input = quoteInput(JSON.parse(raw));
  } catch (error) {
    return NextResponse.json({ error: error instanceof SyntaxError ? "Invalid JSON." : (error as Error).message }, { status: 400 });
  }
  try {
    return NextResponse.json(await simulateTrade(input));
  } catch (error) {
    if (error instanceof RangeError) return NextResponse.json({ error: error.message }, { status: 400 });
    return NextResponse.json({ error: "Could not obtain a block-pinned Base quote. Check Base RPC availability or token addresses." }, { status: 502 });
  }
}
