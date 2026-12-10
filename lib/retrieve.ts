import { CONFLICTS, PASSAGES } from "./data";
import type { Classification, Conflict, Intent, Order, Passage } from "./types";

/**
 * Policy topics each intent needs by default. The classifier adds topics the customer explicitly asks
 * about (asks_about). Retrieval is deterministic: the topics needed → passages carrying those tags.
 */
export const INTENT_BASE_TOPICS: Record<Intent, string[]> = {
  order_status: [],
  delivery_failed_ndr: ["delivery_requests"],
  not_received: [],
  return_request: ["return_window", "return_eligibility", "return_exclusions"],
  exchange_request: ["exchange"],
  refund_status: ["refund_method"],
  refund_method: ["refund_method"],
  product_issue: ["damaged_item"],
  cancel_order: ["cancellation"],
  policy_question: [],
};

export interface RetrievalResult {
  required_topics: string[];
  passages: Passage[];
  /** Conflicts on a topic the answer actually needs → must escalate (A3). */
  blocking_conflicts: Conflict[];
  /** Conflicts touching retrieved passages but not needed for the answer → draft must avoid those facts. */
  avoid_conflicts: Conflict[];
  silent_topics: string[];
}

export function requiredTopics(c: Classification, order: Order | null): string[] {
  const t = new Set<string>(INTENT_BASE_TOPICS[c.intent]);
  for (const a of c.asks_about) t.add(a);
  // A5: with a courier EDD (or live tracking) we answer timing from order data, never from conflicting policy times.
  if (order && ["order_status", "delivery_failed_ndr"].includes(c.intent)) {
    t.delete("delivery_time");
    t.delete("dispatch_time");
  }
  // A10: an order that never reached the customer is not a customer return → no return-policy topics.
  if (order && ["RTO_IN_TRANSIT", "NDR", "IN_TRANSIT", "PROCESSING"].includes(order.fulfillment.status) && c.intent === "return_request") {
    for (const k of ["return_window", "return_eligibility", "return_exclusions", "return_process", "refund_amount", "refund_timeline_return"]) t.delete(k);
  }
  return [...t];
}

export function retrieve(topics: string[]): RetrievalResult {
  const passages = PASSAGES.filter((p) => p.tags.some((tag) => topics.includes(tag)));
  const silent_topics = topics.filter((t) => !PASSAGES.some((p) => p.tags.includes(t)));
  const blocking_conflicts = CONFLICTS.filter((c) => c.tags.some((t) => topics.includes(t)));
  const retrievedIds = new Set(passages.map((p) => p.id));
  const avoid_conflicts = CONFLICTS.filter(
    (c) => !blocking_conflicts.includes(c) && c.passages.some((id) => retrievedIds.has(id)),
  );
  return { required_topics: topics, passages, blocking_conflicts, avoid_conflicts, silent_topics };
}

/** Passages a conflict refers to (shown to the reviewer even if not retrieved by tag). */
export function conflictPassages(conflicts: Conflict[]): Passage[] {
  const ids = new Set(conflicts.flatMap((c) => c.passages));
  return PASSAGES.filter((p) => ids.has(p.id));
}
