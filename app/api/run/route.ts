import { NextResponse } from "next/server";
import { z } from "zod";
import { hasApiKey } from "@/lib/llm";
import { runPipeline } from "@/lib/pipeline";

export const runtime = "nodejs";
export const maxDuration = 120;

const Body = z.object({
  message: z.string().trim().min(3).max(2000),
  order_number: z.string().trim().max(20).nullable().optional(),
});

// Best-effort, per-instance rate limit (serverless instances do not share memory).
const hits = new Map<string, number[]>();
const LIMIT = 15; // requests per 10 minutes per IP

export async function POST(req: Request) {
  if (!hasApiKey()) return NextResponse.json({ error: "Server is missing ANTHROPIC_API_KEY." }, { status: 500 });
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
  const now = Date.now();
  const recent = (hits.get(ip) ?? []).filter((t) => now - t < 600_000);
  if (recent.length >= LIMIT) return NextResponse.json({ error: "Rate limit reached. Try again in a few minutes." }, { status: 429 });
  hits.set(ip, [...recent, now]);

  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Message must be 3–2000 characters." }, { status: 400 });
  try {
    const result = await runPipeline(parsed.data.message, parsed.data.order_number || null);
    return NextResponse.json(result);
  } catch (e) {
    console.error(e);
    return NextResponse.json({ error: e instanceof Error ? e.message : "Pipeline failed" }, { status: 502 });
  }
}
