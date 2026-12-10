/** Central configuration. Values that encode an assumption reference docs/ASSUMPTIONS.md. */
export const CONFIG = {
  AS_OF_DATE: "2026-12-10", // A2: fixed so return-window maths is reproducible
  RETURN_WINDOW_DAYS: 7, // RP-02
  HIGH_VALUE_INR: 5000, // A6
  REPEAT_CONTACTS_THRESHOLD: 2, // A7
  AGENT_MODEL: process.env.AGENT_MODEL || "claude-opus-5-5",
  JUDGE_MODEL: process.env.JUDGE_MODEL || "claude-sonnet-5-5",
  PROMPT_VERSION: (process.env.PROMPT_VERSION || "v1") as "v1" | "v2",
  MAX_REPAIR_ATTEMPTS: 1,
};

/** USD per million tokens (Anthropic first-party list prices). */
export const PRICING: Record<string, { input: number; output: number }> = {
  "claude-opus-5-5": { input: 4, output: 20 },
  "claude-sonnet-5-5": { input: 2, output: 10 },
  "claude-haiku-5-5": { input: 0.1, output: 0.5 },
  "claude-fable-5-2": { input: 8, output: 40 },
};

export const costOf = (model: string, inTok: number, outTok: number) => {
  const p = PRICING[model] ?? PRICING["claude-opus-5-5"];
  return (inTok * p.input + outTok * p.output) / 1_000_000;
};

/** Intents where money moves or could move; used with HIGH_VALUE_INR (A6). */
export const MONEY_INTENTS = new Set([
  "cancel_order",
  "return_request",
  "refund_status",
  "refund_method",
  "product_issue",
  "not_received",
  "exchange_request",
]);
