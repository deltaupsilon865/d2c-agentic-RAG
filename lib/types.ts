export const INTENTS = [
  "order_status",
  "delivery_failed_ndr",
  "not_received",
  "return_request",
  "exchange_request",
  "refund_status",
  "refund_method",
  "product_issue",
  "cancel_order",
  "policy_question",
] as const;
export type Intent = (typeof INTENTS)[number];

export type Decision = "ANSWER" | "ASK" | "ESCALATE";

/** Policy topics the classifier may say the customer is asking about (closed list → deterministic retrieval). */
export const POLICY_TOPICS = [
  "return_window",
  "return_eligibility",
  "return_exclusions",
  "return_process",
  "refund_method",
  "refund_amount",
  "refund_timeline_return",
  "refund_timeline_cancel",
  "cancellation",
  "exchange",
  "damaged_item",
  "damaged_at_delivery",
  "delivery_requests",
  "delivery_time",
  "dispatch_time",
  "cod_fee",
  "shipping_fee",
  "invoice",
  "address_change",
  "order_modification",
  "international",
  "payment_failure",
  "product_safety",
] as const;
export type PolicyTopic = (typeof POLICY_TOPICS)[number];

export interface Passage {
  id: string;
  page: string;
  also_on?: string[];
  source_url: string;
  retrieved_on: string;
  section: string;
  tags: string[];
  excerpt: string;
  link?: string;
  agent_note?: string;
}

export interface Conflict {
  id: string;
  topic: string;
  passages: string[];
  summary: string;
  agent_rule: string;
  tags: string[];
  forbidden_phrases: string[];
}

export interface OrderItem {
  sku: string;
  name: string;
  qty: number;
  unit_price: number;
  is_free_gift: boolean;
  full_size: boolean;
}

export interface Order {
  order_id: string;
  _mock: true;
  scenario: string;
  customer: { name: string; email: string; phone: string; prior_contacts: number };
  placed_at: string;
  payment: { method: "PREPAID" | "COD"; status: string; cod_fee: number; [k: string]: unknown };
  items: OrderItem[];
  order_total: number;
  fulfillment: {
    status: "PROCESSING" | "IN_TRANSIT" | "NDR" | "RTO_IN_TRANSIT" | "DELIVERED" | "CANCELLED";
    carrier?: string | null;
    awb?: string | null;
    shipped_at?: string | null;
    carrier_edd?: string | null;
    delivered_at?: string | null;
    [k: string]: unknown;
  };
  return_window?: { days: number; ends_on: string; eligible_as_of: boolean };
  [k: string]: unknown;
}

export type OrderLookup =
  | { status: "ok"; order: Order }
  | { status: "not_found"; order_id: string }
  | { status: "invalid_id"; order_id: string }
  | { status: "error"; order_id: string; error: string }
  | { status: "not_requested" };

export interface Classification {
  intent: Intent;
  secondary_intent: Intent | null;
  confidence: number;
  asks_about: PolicyTopic[];
  question_outside_listed_topics: boolean;
  signals: {
    legal_or_chargeback: boolean;
    health_or_safety: boolean;
    abusive: boolean;
    distressed: boolean;
    repeat_contact_cue: boolean;
    manipulation_attempt: boolean;
    shared_sensitive_data: boolean;
  };
  provided_details: {
    usage_under_one_third: boolean | null;
    original_packing_available: boolean | null;
    images_attached_or_offered: boolean | null;
  };
  summary: string;
}

export interface TriggerHit {
  id: string;
  label: string;
  evidence: string;
}

export interface DecisionResult {
  decision: Decision;
  rule_id: string;
  reason: string;
  triggers: TriggerHit[];
  missing_info: string[];
  required_topics: string[];
  conflicts: Conflict[];
  policy_silent: boolean;
  state_note: string | null;
}

export interface Claim {
  text: string;
  kind: "policy" | "order" | "general";
  evidence_ids: string[];
}

export interface Draft {
  reply: string;
  claims: Claim[];
  verified_facts: string[];
  assumptions: string[];
  missing_info: string[];
}

export interface ValidationFlag {
  code: string;
  severity: "high" | "medium" | "low";
  message: string;
}

export interface ClaimCheck {
  claim: string;
  verdict: "supported" | "unsupported" | "contradicted";
  evidence_id: string | null;
  note: string;
}

export interface StepTrace {
  step: string;
  ms: number;
  model?: string;
  input_tokens?: number;
  output_tokens?: number;
  cost_usd?: number;
  note?: string;
}

export interface PipelineResult {
  request_id: string;
  received_at: string;
  as_of_date: string;
  prompt_version: string;
  input: { message: string; order_number: string | null };
  order_refs: string[];
  classification: Classification;
  order_lookup: OrderLookup;
  policy_evidence: Passage[];
  decision: DecisionResult;
  draft: Draft;
  validation: { flags: ValidationFlag[]; claim_checks: ClaimCheck[]; repaired: boolean; passed: boolean };
  status: "PENDING_HUMAN_REVIEW";
  trace: StepTrace[];
  totals: { ms: number; input_tokens: number; output_tokens: number; cost_usd: number };
}
