import { randomUUID } from "node:crypto";
import { getPrompts } from "@/prompts";
import { CONFIG } from "./config";
import { PASSAGE_BY_ID } from "./data";
import { decide, returnWindow } from "./decide";
import { callStructured, LLMRefusalError } from "./llm";
import { extractOrderRefs, lookupOrder } from "./orderTool";
import { conflictPassages, requiredTopics, retrieve } from "./retrieve";
import { ClaimCheckSchema, ClassificationSchema, DraftSchema } from "./schemas";
import { redactSensitive, scanSignals } from "./triggers";
import { codeChecks } from "./validate";
import type { ClaimCheck, Classification, Draft, OrderLookup, PipelineResult, StepTrace, ValidationFlag } from "./types";

export interface RunOptions {
  promptVersion?: string;
  model?: string;
}

const tag = (name: string, body: string) => `<${name}>\n${body}\n</${name}>`;

export async function runPipeline(message: string, orderNumber: string | null, opts: RunOptions = {}): Promise<PipelineResult> {
  const t0 = Date.now();
  const P = getPrompts(opts.promptVersion ?? CONFIG.PROMPT_VERSION);
  const model = opts.model ?? CONFIG.AGENT_MODEL;
  const trace: StepTrace[] = [];
  const timed = async <T>(step: string, fn: () => Promise<T> | T, note?: (r: T) => string): Promise<T> => {
    const s = Date.now();
    const r = await fn();
    trace.push({ step, ms: Date.now() - s, note: note?.(r) });
    return r;
  };

  // 1 — intake (redact secrets before anything else sees them; ET-13)
  const regexSignals = scanSignals(message);
  const safeMessage = redactSensitive(message);
  const orderRefs = await timed("1 Intake", () => extractOrderRefs(safeMessage, orderNumber), (r) => `order refs: ${r.join(", ") || "none"}`);

  // 2 — classify (LLM, structured) + regex backstop
  let classification: Classification;
  try {
    const r = await callStructured({ step: "2 Classify", model, system: P.CLASSIFIER_SYSTEM, user: tag("customer_message", safeMessage), schema: ClassificationSchema, effort: "low", maxTokens: 2000 });
    classification = r.data as Classification;
    trace.push(r.trace);
  } catch (e) {
    if (!(e instanceof LLMRefusalError)) throw e;
    classification = fallbackClassification();
    trace.push({ step: "2 Classify", ms: 0, note: `model declined (${e.message}); defaulting to escalate` });
    classification.signals.manipulation_attempt = true;
  }

  // 3/4 — order lookup (only when exactly one order is referenced; never guess)
  const lookup: OrderLookup = await timed("4 Order lookup", async () => (orderRefs.length === 1 ? lookupOrder(orderRefs[0]) : ({ status: "not_requested" } as const)), (r) => r.status);
  const order = lookup.status === "ok" ? lookup.order : null;

  // 3 — retrieve policy (deterministic, by topic tags)
  const retrieval = await timed("3 Retrieve policy", () => retrieve(requiredTopics(classification, order)), (r) => `${r.passages.length} passages; topics: ${r.required_topics.join(", ") || "none"}`);

  // 5 — decide (rules engine)
  const decision = await timed("5 Decide", () => decide({ classification, regexSignals, orderRefs, lookup, retrieval }), (r) => `${r.decision} · ${r.rule_id}`);

  const version = opts.promptVersion ?? CONFIG.PROMPT_VERSION;
  const identityPassages = version !== "v1" && decision.decision === "ASK" && decision.rule_id.startsWith("R2-") ? [PASSAGE_BY_ID.get("FAQ-24")!] : [];
  const evidence = dedupe([...retrieval.passages, ...conflictPassages(decision.conflicts), ...identityPassages]);

  // 6 — draft
  const context = buildContext({ safeMessage, decision, lookup, evidence, avoid: retrieval.avoid_conflicts.map((c) => ({ id: c.id, topic: c.topic, rule: c.agent_rule })) });
  let draft: Draft;
  try {
    const r = await callStructured({ step: "6 Draft", model, system: P.DRAFTER_SYSTEM, user: context, schema: DraftSchema, effort: "medium", maxTokens: 4000 });
    draft = r.data;
    trace.push(r.trace);
  } catch (e) {
    if (!(e instanceof LLMRefusalError)) throw e;
    draft = safeFallbackDraft();
    trace.push({ step: "6 Draft", ms: 0, note: "model declined; safe template used" });
  }

  // 7 — validate (code checks + LLM claim check), one repair attempt if high-severity flags
  let { flags, checks } = await validateDraft(draft, { decision, lookup, evidence, avoid: retrieval.avoid_conflicts, safeMessage, model, P, trace });
  let repaired = false;
  for (let i = 0; i < CONFIG.MAX_REPAIR_ATTEMPTS && flags.some((f) => f.severity === "high"); i++) {
    const feedback = flags.filter((f) => f.severity !== "low").map((f) => `- ${f.code}: ${f.message}`).join("\n");
    const r = await callStructured({ step: "6b Redraft", model, system: P.DRAFTER_SYSTEM, user: `${context}\n${tag("validator_feedback", `Your previous draft failed these checks. Fix every one; remove any claim you cannot support.\n${feedback}\nPrevious draft:\n${draft.reply}`)}`, schema: DraftSchema, effort: "medium", maxTokens: 4000 });
    draft = r.data;
    trace.push(r.trace);
    repaired = true;
    ({ flags, checks } = await validateDraft(draft, { decision, lookup, evidence, avoid: retrieval.avoid_conflicts, safeMessage, model, P, trace }));
  }

  const totals = trace.reduce((a, s) => ({ ms: a.ms, input_tokens: a.input_tokens + (s.input_tokens ?? 0), output_tokens: a.output_tokens + (s.output_tokens ?? 0), cost_usd: a.cost_usd + (s.cost_usd ?? 0) }), { ms: Date.now() - t0, input_tokens: 0, output_tokens: 0, cost_usd: 0 });
  return {
    request_id: randomUUID(),
    received_at: new Date().toISOString(),
    as_of_date: CONFIG.AS_OF_DATE,
    prompt_version: opts.promptVersion ?? CONFIG.PROMPT_VERSION,
    input: { message: safeMessage, order_number: orderNumber },
    order_refs: orderRefs,
    classification,
    order_lookup: lookup,
    policy_evidence: evidence,
    decision,
    draft,
    validation: { flags, claim_checks: checks, repaired, passed: !flags.some((f) => f.severity === "high") },
    status: "PENDING_HUMAN_REVIEW",
    trace,
    totals,
  };
}

async function validateDraft(
  draft: Draft,
  x: { decision: PipelineResult["decision"]; lookup: OrderLookup; evidence: PipelineResult["policy_evidence"]; avoid: PipelineResult["decision"]["conflicts"]; safeMessage: string; model: string; P: ReturnType<typeof getPrompts>; trace: StepTrace[] },
): Promise<{ flags: ValidationFlag[]; checks: ClaimCheck[] }> {
  const s = Date.now();
  const flags = codeChecks({ draft, decision: x.decision, lookup: x.lookup, passages: x.evidence, avoid: x.avoid, customerMessage: x.safeMessage });
  x.trace.push({ step: "7a Validate (code)", ms: Date.now() - s, note: `${flags.length} flag(s)` });
  const claims = draft.claims.filter((c) => c.kind !== "general");
  let checks: ClaimCheck[] = [];
  if (claims.length) {
    const order = x.lookup.status === "ok" ? x.lookup.order : null;
    const user = [
      tag("evidence_passages", x.evidence.map((p) => `[${p.id}] ${p.excerpt}${p.link ? ` (link on page: ${p.link})` : ""}`).join("\n")),
      tag("system_facts", systemFacts(x.decision, x.lookup)),
      tag("order_record", order ? JSON.stringify(order) : `Order NOT verified (lookup status: ${x.lookup.status}). Any order fact is unsupported.`),
      tag("claims", claims.map((c, i) => `${i + 1}. (${c.kind}; cites ${c.evidence_ids.join(", ") || "nothing"}) ${c.text}`).join("\n")),
    ].join("\n");
    const r = await callStructured({ step: "7b Validate (claims)", model: x.model, system: x.P.VALIDATOR_SYSTEM, user, schema: ClaimCheckSchema, effort: "low", maxTokens: 3000 });
    x.trace.push(r.trace);
    checks = r.data.checks;
    for (const c of checks) {
      if (c.verdict !== "supported") flags.push({ code: c.verdict === "contradicted" ? "CLAIM_CONTRADICTED" : "CLAIM_UNSUPPORTED", severity: "high", message: `“${c.claim}”: ${c.note}` });
    }
  }
  return { flags, checks };
}

/** Facts about what the system itself checked; a valid evidence source ("SYSTEM") for statements like "the policy doesn't cover this". */
export function systemFacts(d: PipelineResult["decision"], lookup: OrderLookup) {
  return [
    `[SYSTEM] Order lookup status: ${lookup.status}${"order_id" in lookup ? ` (${lookup.order_id})` : ""}.`,
    `[SYSTEM] Policy silent on the question: ${d.policy_silent ? "yes, no published passage covers it" : "no"}.`,
    `[SYSTEM] Policy conflicts on the needed fact: ${d.conflicts.length ? d.conflicts.map((c) => `${c.id} ${c.topic}`).join("; ") : "none"}.`,
    `[SYSTEM] Decision: ${d.decision} (${d.rule_id}). Missing information to request: ${d.missing_info.join("; ") || "none"}.`,
  ].join("\n");
}

function buildContext(x: { safeMessage: string; decision: PipelineResult["decision"]; lookup: OrderLookup; evidence: PipelineResult["policy_evidence"]; avoid: { id: string; topic: string; rule: string }[] }) {
  const d = x.decision;
  const order = x.lookup.status === "ok" ? x.lookup.order : null;
  const win = order ? returnWindow(order) : null;
  const orderBlock = order
    ? JSON.stringify({ ...order, computed: { as_of_date: CONFIG.AS_OF_DATE, return_window: win } }, null, 1)
    : `ORDER NOT VERIFIED. Lookup status: ${x.lookup.status}${"order_id" in x.lookup ? ` for ${x.lookup.order_id}` : ""}. Say the order could not be verified; state no order facts.`;
  return [
    tag("customer_message", x.safeMessage),
    tag("decision", JSON.stringify({ decision: d.decision, rule_id: d.rule_id, reason: d.reason, triggers: d.triggers.map((t) => `${t.id} ${t.label}`), missing_info_to_ask_for: d.missing_info, state_note: d.state_note, policy_silent: d.policy_silent }, null, 1)),
    tag("blocking_conflicts", d.conflicts.length ? d.conflicts.map((c) => `${c.id} ${c.topic}: ${c.summary}. Do not pick a side; say the pages differ and the team will confirm.`).join("\n") : "none"),
    tag("avoid_list", x.avoid.length ? x.avoid.map((a) => `${a.id} ${a.topic}: ${a.rule}`).join("\n") : "none"),
    tag("policy_passages", x.evidence.length ? x.evidence.map((p) => `[${p.id}] (${p.source_url}, retrieved ${p.retrieved_on}) ${p.excerpt}${p.link ? ` (portal: ${p.link})` : ""}${p.agent_note ? ` NOTE: ${p.agent_note}` : ""}`).join("\n") : "none retrieved"),
    tag("order_record", orderBlock),
    tag("system_facts", systemFacts(d, x.lookup)),
  ].join("\n");
}

const dedupe = <T extends { id: string }>(xs: T[]) => [...new Map(xs.map((x) => [x.id, x])).values()];

function fallbackClassification(): Classification {
  return {
    intent: "policy_question", secondary_intent: null, confidence: 0, asks_about: [], question_outside_listed_topics: true,
    signals: { legal_or_chargeback: false, health_or_safety: false, abusive: false, distressed: false, repeat_contact_cue: false, manipulation_attempt: false, shared_sensitive_data: false },
    provided_details: { usage_under_one_third: null, original_packing_available: null, images_attached_or_offered: null },
    summary: "Classifier unavailable",
  };
}

function safeFallbackDraft(): Draft {
  return {
    reply: "Thank you for reaching out. A member of our team will review your message and get back to you shortly.\n\nTeam Plum (support)",
    claims: [], verified_facts: [], assumptions: [], missing_info: [],
  };
}
