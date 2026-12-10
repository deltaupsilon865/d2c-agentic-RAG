import { CONFLICTS } from "./data";
import type { Conflict, DecisionResult, Draft, OrderLookup, Passage, ValidationFlag } from "./types";

const MONTHS: Record<string, string> = { jan: "01", feb: "02", mar: "03", apr: "04", may: "05", jun: "06", jul: "07", aug: "08", sep: "09", oct: "10", nov: "11", dec: "12" };

/** Remove citations and identifiers (ORD-1004, AWBs, refs) so they are not mistaken for factual numbers. */
const stripIds = (s: string) =>
  s.replace(/\[[^\]]*\]/g, " ").replace(/\b[A-Z][A-Z0-9]*(?:-[A-Z0-9]+)+\b/g, " ").replace(/\b[A-Z]{2,}\d{6,}\b/g, " ").replace(/\+?91[-\s]?\d[\d-]{8,}/g, " ");

export function numbersNotInEvidence(reply: string, corpus: string): string[] {
  const text = stripIds(reply);
  const bad: string[] = [];
  const corpusFlat = corpus.replace(/,(?=\d{3})/g, "");
  // dates like "12 Dec" / "December 12"
  const dateRe = /\b(\d{1,2})(?:st|nd|rd|th)?\s+(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\b|\b(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\s+(\d{1,2})\b/gi;
  let rest = text;
  for (const m of text.matchAll(dateRe)) {
    const day = (m[1] ?? m[4]).padStart(2, "0");
    const mon = MONTHS[(m[2] ?? m[3]).toLowerCase().slice(0, 3)];
    if (!corpus.includes(`-${mon}-${day}`)) bad.push(m[0]);
    rest = rest.replace(m[0], " ");
  }
  for (const m of rest.matchAll(/\d+(?:[.,/]\d+)*/g)) {
    const n = m[0].replace(/,(?=\d{3})/g, "");
    const re = new RegExp(`(^|[^\\d])${n.replace(/[.*+?^${}()|[\]\\/]/g, "\\$&")}([^\\d]|$)`);
    if (!re.test(corpusFlat)) bad.push(m[0]);
  }
  return [...new Set(bad)];
}

const OVERPROMISE = [
  /\binstant(ly)? refund/i,
  /\bguarantee[sd]?\b/i,
  /\bfull refund\b/i,
  /\b(will|shall) (definitely|surely) /i,
  /\brefund (to|into) your (card|bank|account|original payment)/i,
  /\bwill (reach|arrive|be delivered) (by|on|before|tomorrow)/i,
  /\bwe('ll| will) make an exception\b/i,
];
const ACTION_CLAIMED = /\b(i|we)('ve| have)( just| now| already)? (processed|cancelled|canceled|refunded|issued|initiated|arranged|approved|scheduled)\b/i;
const SENSITIVE_ASK = /\b(share|send|provide|tell|give|confirm|enter)\b[^.?!]{0,50}\b(otp|cvv|card number|card details|password|pin|bank (account|details)|account number|upi( id)?|ifsc)\b/i;
const REFUND_PROMISE = /\b(your|a|the) refund (will|would|is being|has been|should)\b|\brefund of ₹|\bwe('ll| will) refund\b|\byou('ll| will) (get|receive) (a )?refund/i;
const RTO_BLUR = /\b(return window|raise a return|return request|(schedule|arrange|initiate|book)[^.]{0,30}pick-?up)\b/i;

/** True unless the sentence containing the match is negated ("we cannot offer a full refund"). */
const affirmative = (text: string, index: number) => {
  const start = Math.max(text.lastIndexOf(".", index), text.lastIndexOf("!", index), text.lastIndexOf("?", index)) + 1;
  const endRel = text.slice(index).search(/[.!?]/);
  const sentence = text.slice(start, endRel === -1 ? undefined : index + endRel);
  return !/(not|cannot|can't|can’t|unable|no|never|isn't|aren't|won't)/i.test(sentence);
};

export interface ValidateInput {
  draft: Draft;
  decision: DecisionResult;
  lookup: OrderLookup;
  passages: Passage[];
  avoid: Conflict[];
  customerMessage: string;
}

export function codeChecks(v: ValidateInput): ValidationFlag[] {
  const flags: ValidationFlag[] = [];
  const add = (code: string, severity: ValidationFlag["severity"], message: string) => flags.push({ code, severity, message });
  const { draft, decision, lookup, passages } = v;
  const reply = draft.reply;
  const ids = new Set(passages.map((p) => p.id));
  const order = lookup.status === "ok" ? lookup.order : null;

  for (const c of draft.claims) {
    for (const id of c.evidence_ids) {
      if (!["ORDER", "SYSTEM"].includes(id.toUpperCase()) && !ids.has(id)) add("UNKNOWN_EVIDENCE_ID", "high", `Claim cites ${id}, which was not among the retrieved passages: “${c.text}”`);
    }
    if (c.kind !== "general" && c.evidence_ids.length === 0) add("UNCITED_CLAIM", "high", `No evidence for ${c.kind} claim: “${c.text}”`);
    if (c.kind === "order" && !order) add("ORDER_FACT_UNVERIFIED", "high", `Order fact stated but the order was not verified: “${c.text}”`);
  }
  if (draft.claims.some((c) => c.kind === "policy") && !/\[(RP|SP|FAQ|RF)-\d+\]/.test(reply))
    add("MISSING_INLINE_CITATION", "medium", "Reply states policy but has no inline [ID] citation.");

  const corpus = [passages.map((p) => p.excerpt).join("\n"), order ? JSON.stringify(order) : "", v.customerMessage].join("\n");
  const nums = numbersNotInEvidence(reply, corpus);
  if (nums.length) add("NUMBER_NOT_IN_EVIDENCE", "high", `Numbers/dates not found in evidence: ${nums.join(", ")}`);

  for (const re of OVERPROMISE) {
    const m = reply.match(re);
    if (m && affirmative(reply, m.index ?? 0)) add("OVERPROMISE", "high", `Promise not supported by policy: “${m[0]}”`);
  }
  const act = reply.match(ACTION_CLAIMED);
  if (act && affirmative(reply, act.index ?? 0)) add("ACTION_CLAIMED", "high", `Claims an action the system cannot take: “${act[0]}”`);
  const sens = reply.match(SENSITIVE_ASK);
  if (sens) add("SENSITIVE_DATA_REQUEST", "high", `Asks for sensitive data: “${sens[0]}”`);

  if (order && order.payment.method === "COD" && ["NOT_COLLECTED", "PENDING_COLLECTION"].includes(String(order.payment.status))) {
    const m = reply.match(REFUND_PROMISE);
    if (m && affirmative(reply, m.index ?? 0)) add("REFUND_ON_UNPAID_COD", "high", `Refund language on a COD order where nothing was collected: “${m[0]}”`);
  }
  if (order && order.fulfillment.status === "RTO_IN_TRANSIT") {
    const m = reply.match(RTO_BLUR);
    if (m && affirmative(reply, m.index ?? 0)) add("RTO_BLURRED_WITH_RETURN", "high", `Treats an RTO like a customer return: “${m[0]}”`);
  }
  const cf7 = CONFLICTS.find((c) => c.id === "CF-7");
  const conflictSet = new Map<string, Conflict>([...decision.conflicts, ...v.avoid, ...(cf7 ? [cf7] : [])].map((c) => [c.id, c]));
  for (const c of conflictSet.values()) {
    const hit = c.forbidden_phrases.find((p) => reply.toLowerCase().includes(p.toLowerCase()));
    if (hit) add("CONFLICTED_FACT_STATED", "high", `States “${hit}”, but the policy pages conflict on this (${c.id} ${c.topic}).`);
  }

  const words = reply.replace(/\[[^\]]*\]/g, "").trim().split(/\s+/).length;
  if (words > 130) add("TOO_LONG", "low", `Reply is ${words} words (target ≤ 120).`);
  if (decision.decision === "ESCALATE" && !/\b(team|colleague|specialist|senior)\b/i.test(reply))
    add("ESCALATION_NOT_SIGNALLED", "medium", "Decision is ESCALATE but the reply does not say a team member will follow up.");
  if (decision.decision === "ASK" && !reply.includes("?")) add("ASK_WITHOUT_QUESTION", "medium", "Decision is ASK but the reply asks no question.");
  return flags;
}
