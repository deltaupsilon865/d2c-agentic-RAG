import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import type { z } from "zod";
import { costOf } from "./config";
import type { StepTrace } from "./types";

let _client: Anthropic | null = null;
const client = () => (_client ??= new Anthropic({ maxRetries: 2, timeout: 90_000 }));

export class LLMRefusalError extends Error {
  constructor(public category: string | null) {
    super(`Model declined the request${category ? ` (${category})` : ""}`);
  }
}

export interface StructuredCall<S extends z.ZodType> {
  step: string;
  model: string;
  system: string;
  user: string;
  schema: S;
  effort?: "low" | "medium" | "high";
  maxTokens?: number;
}

/**
 * One structured-output call. Uses server-side refusal fallbacks (beta) so a rare safety decline on the
 * primary model is retried on a fallback model inside the same call. Returns parsed output + trace entry.
 */
export async function callStructured<S extends z.ZodType>(c: StructuredCall<S>): Promise<{ data: z.infer<S>; trace: StepTrace }> {
  const t0 = Date.now();
  const res = await client().beta.messages.parse({
    model: c.model,
    max_tokens: c.maxTokens ?? 8000,
    betas: ["server-side-fallback-2026-07-01"],
    fallbacks: "default",
    system: c.system,
    messages: [{ role: "user", content: c.user }],
    output_config: { effort: c.effort ?? "low", format: betaZodOutputFormat(c.schema) },
  });
  const ms = Date.now() - t0;
  if (res.stop_reason === "refusal") {
    const cat = (res as unknown as { stop_details?: { category?: string | null } }).stop_details?.category ?? null;
    throw new LLMRefusalError(cat);
  }
  if (res.stop_reason === "max_tokens") throw new Error(`${c.step}: output truncated (max_tokens)`);
  if (!res.parsed_output) throw new Error(`${c.step}: model output did not match the schema`);
  const inTok = res.usage.input_tokens + (res.usage.cache_read_input_tokens ?? 0) + (res.usage.cache_creation_input_tokens ?? 0);
  const outTok = res.usage.output_tokens;
  return {
    data: res.parsed_output as z.infer<S>,
    trace: { step: c.step, ms, model: res.model, input_tokens: inTok, output_tokens: outTok, cost_usd: costOf(res.model, inTok, outTok) },
  };
}

export const hasApiKey = () => Boolean(process.env.ANTHROPIC_API_KEY || process.env.ANTHROPIC_AUTH_TOKEN);
