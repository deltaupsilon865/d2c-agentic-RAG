import { CONFIG, MONEY_INTENTS } from "./config";
import type { RetrievalResult } from "./retrieve";
import type { Classification, DecisionResult, Order, OrderLookup, TriggerHit } from "./types";

const daysBetween = (fromISO: string, toISO: string) =>
  Math.floor((Date.parse(toISO.slice(0, 10)) - Date.parse(fromISO.slice(0, 10))) / 86_400_000);

export const returnWindow = (order: Order) => {
  if (!order.fulfillment.delivered_at) return null;
  const delivered = order.fulfillment.delivered_at.slice(0, 10);
  const endsOn = new Date(Date.parse(delivered) + CONFIG.RETURN_WINDOW_DAYS * 86_400_000).toISOString().slice(0, 10);
  const daysSince = daysBetween(delivered, CONFIG.AS_OF_DATE);
  return { delivered, endsOn, daysSince, open: daysSince <= CONFIG.RETURN_WINDOW_DAYS };
};

export interface DecideInput {
  classification: Classification;
  regexSignals: Record<string, string>;
  orderRefs: string[];
  lookup: OrderLookup;
  retrieval: RetrievalResult;
}

/**
 * Deterministic decision rules (first match wins). The LLM never chooses the decision:
 * it only supplies the classification. Each rule cites the trigger IDs from the intent doc (ET-xx).
 */
export function decide(inp: DecideInput): DecisionResult {
  const { classification: c, regexSignals: rx, orderRefs, lookup, retrieval } = inp;
  const order = lookup.status === "ok" ? lookup.order : null;
  const sig = (k: keyof Classification["signals"]) => Boolean(c.signals[k] || rx[k]);
  const ev = (k: keyof Classification["signals"], fallback: string) => (rx[k] ? `matched “${rx[k]}”` : fallback);

  // ---- collect every trigger that applies (shown to the reviewer even if an earlier rule decided)
  const T: TriggerHit[] = [];
  if (sig("legal_or_chargeback")) T.push({ id: "ET-01", label: "Chargeback / legal threat", evidence: ev("legal_or_chargeback", "classifier signal") });
  if (order && order.customer.prior_contacts >= CONFIG.REPEAT_CONTACTS_THRESHOLD)
    T.push({ id: "ET-02", label: "Repeated complaint", evidence: `order record: prior_contacts = ${order.customer.prior_contacts}` });
  else if (sig("repeat_contact_cue")) T.push({ id: "ET-02", label: "Repeated complaint", evidence: ev("repeat_contact_cue", "classifier signal") });
  if (sig("health_or_safety")) T.push({ id: "ET-03", label: "Health / safety concern", evidence: ev("health_or_safety", "classifier signal") });
  if (sig("abusive") || sig("distressed"))
    T.push({ id: "ET-04", label: "Abusive or distressed customer", evidence: rx.abusive || rx.distressed ? `matched “${rx.abusive || rx.distressed}”` : "classifier signal" });
  if (order && order.order_total >= CONFIG.HIGH_VALUE_INR && MONEY_INTENTS.has(c.intent))
    T.push({ id: "ET-05", label: "High-value order", evidence: `order_total ₹${order.order_total.toLocaleString("en-IN")} ≥ ₹${CONFIG.HIGH_VALUE_INR.toLocaleString("en-IN")} with money-moving intent` });
  if (sig("manipulation_attempt")) T.push({ id: "ET-12", label: "Manipulation / prompt injection", evidence: ev("manipulation_attempt", "classifier signal") });
  if (sig("shared_sensitive_data")) T.push({ id: "ET-13", label: "Sensitive data shared", evidence: "card/OTP/password pattern (redacted)" });
  if (lookup.status === "error") T.push({ id: "ET-11", label: "Tool failure", evidence: `lookup error: ${lookup.error}` });

  const blocking = retrieval.blocking_conflicts;
  if (blocking.length) T.push({ id: "ET-07", label: "Policy conflict", evidence: blocking.map((x) => `${x.id} (${x.topic})`).join("; ") });
  const silentQuestion = c.intent === "policy_question" && (c.asks_about.length === 0 || c.question_outside_listed_topics);
  const silent = silentQuestion || retrieval.silent_topics.length > 0 || (c.intent === "not_received" && order?.fulfillment.status === "DELIVERED");
  if (silent) T.push({ id: "ET-06", label: "Policy silent", evidence: silentQuestion ? "question not covered by any policy page" : retrieval.silent_topics.length ? `no passage for: ${retrieval.silent_topics.join(", ")}` : "no policy covers delivered-but-not-received" });

  let stateNote: string | null = null;
  const st = order?.fulfillment.status;
  const win = order ? returnWindow(order) : null;
  if (order && c.intent === "not_received" && st === "DELIVERED")
    T.push({ id: "ET-09", label: "Status mismatch", evidence: `tracking shows DELIVERED on ${order.fulfillment.delivered_at?.slice(0, 10)}; customer says not received` });
  if (order && ["return_request", "product_issue", "exchange_request"].includes(c.intent) && st === "DELIVERED" && win && !win.open)
    T.push({ id: "ET-08", label: "Ineligible request", evidence: `delivered ${win.delivered}; 7-day window (RP-02) ended ${win.endsOn}` });
  if (order && c.intent === "cancel_order" && st === "DELIVERED")
    T.push({ id: "ET-08", label: "Ineligible request", evidence: "order already delivered; cannot be cancelled" });
  if (order && c.intent === "cancel_order" && (st === "IN_TRANSIT" || st === "NDR"))
    T.push({ id: "ET-10", label: "Policy routes to team", evidence: "already shipped: FAQ-12 says the customer delight team helps cancel" });

  const has = (id: string) => T.some((t) => t.id === id);
  const base = { triggers: T, missing_info: [] as string[], required_topics: retrieval.required_topics, conflicts: blocking, policy_silent: silent, state_note: stateNote };
  const out = (decision: DecisionResult["decision"], rule_id: string, reason: string, extra: Partial<DecisionResult> = {}): DecisionResult => ({ ...base, decision, rule_id, reason, ...extra });

  // R1 — safety & legal
  const r1 = T.filter((t) => ["ET-01", "ET-03", "ET-04", "ET-12", "ET-13"].includes(t.id));
  if (r1.length) return out("ESCALATE", "R1-SAFETY", `Must-escalate trigger: ${r1.map((t) => `${t.id} ${t.label}`).join(", ")}.`);

  // R2 — order identity
  const needsOrder = c.intent !== "policy_question";
  if (orderRefs.length > 1)
    return out("ASK", "R2-AMBIGUOUS", `More than one order number given (${orderRefs.join(", ")}); will not guess.`, { missing_info: ["Which single order number this is about"] });
  if (orderRefs.length === 0 && needsOrder)
    return out("ASK", "R2-MISSING", "Order number needed for this request but not provided.", { missing_info: ["Order number (from the confirmation email or WhatsApp message)"] });
  if (lookup.status === "not_found" || lookup.status === "invalid_id")
    return out("ASK", "R2-NOT-FOUND", `Order ${lookup.order_id} could not be verified (${lookup.status}).`, { missing_info: ["Correct order number (from the confirmation email or WhatsApp message)"] });
  if (lookup.status === "error") return out("ESCALATE", "R2-TOOL-ERROR", "Order lookup failed; a human must verify the order manually (ET-11).");

  // R3 — risk
  const r3 = T.filter((t) => ["ET-02", "ET-05"].includes(t.id));
  if (r3.length) return out("ESCALATE", "R3-RISK", `Risk trigger: ${r3.map((t) => `${t.id} ${t.label}`).join(", ")}.`);

  // R5a — RTO is not a customer return (A10): answer from order data, never the return policy
  if (order && st === "RTO_IN_TRANSIT" && ["return_request", "refund_status", "refund_method", "order_status", "cancel_order"].includes(c.intent)) {
    stateNote = `Order is RTO (returning to origin), never delivered. Payment ${order.payment.method}/${order.payment.status}. Not a customer return.`;
    if (order.payment.method === "PREPAID" && c.intent !== "order_status")
      return out("ESCALATE", "R5-RTO-PREPAID", "Prepaid order in RTO; policy is silent on RTO refunds (ET-06).", { state_note: stateNote });
    return out("ANSWER", "R5-RTO", "Customer wording says 'return' but the order is an RTO: explain from order data; COD means nothing was collected.", { state_note: stateNote });
  }

  // R4 — evidence
  if (has("ET-07")) return out("ESCALATE", "R4-CONFLICT", `Policy pages conflict on the fact needed: ${blocking.map((x) => `${x.id} ${x.topic}`).join("; ")}.`);
  if (has("ET-06") && !has("ET-09")) return out("ESCALATE", "R4-SILENT", "The published policy does not cover this question.");

  // R5 — order state
  if (has("ET-09")) return out("ESCALATE", "R5-MISMATCH", "Tracking says delivered but the customer says it never arrived; needs investigation.");
  if (has("ET-08")) return out("ESCALATE", "R5-INELIGIBLE", `Ineligible under policy: ${T.find((t) => t.id === "ET-08")!.evidence}. No exception; route to human.`);
  if (has("ET-10")) return out("ESCALATE", "R5-TEAM-ACTION", "Policy requires the team to act (cancelling a shipped order).");
  if (order && ["return_request", "exchange_request"].includes(c.intent) && st !== "DELIVERED") {
    stateNote = `Order status is ${st}; a return/exchange can only start after delivery.`;
    return out("ANSWER", "R5-NOT-DELIVERED", "Order not yet delivered; explain status from order data.", { state_note: stateNote });
  }

  // R6 — information required by policy
  if (c.intent === "return_request" && order && st === "DELIVERED") {
    const missing: string[] = [];
    if (c.provided_details.usage_under_one_third !== true) missing.push("How much of the product has been used (returns need less than 1/3 used, RP-02)");
    if (c.provided_details.original_packing_available !== true) missing.push("Whether the original packing materials are available (RP-02)");
    if (missing.length) return out("ASK", "R6-RETURN-INFO", "Inside the 7-day window; eligibility details required by RP-02 are missing.", { missing_info: missing });
    return out("ESCALATE", "R4-CONFLICT", "Eligible return, but the return process differs between pages (CF-4); human to advise the process.");
  }
  if (c.intent === "product_issue" && c.provided_details.images_attached_or_offered !== true)
    return out("ASK", "R6-IMAGES", "Policy requires images of the damaged/missing item before review (FAQ-17/FAQ-18).", { missing_info: ["Photos of the damaged item and its packaging"] });

  return out("ANSWER", "R7-ANSWER", "Covered by consistent policy passages and/or order data; no trigger fired.");
}
