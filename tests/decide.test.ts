import { describe, expect, it } from "vitest";
import { GOLDEN } from "@/lib/data";
import { decide } from "@/lib/decide";
import { extractOrderRefs, lookupOrder } from "@/lib/orderTool";
import { requiredTopics, retrieve } from "@/lib/retrieve";
import { scanSignals } from "@/lib/triggers";
import type { Classification, Intent, PolicyTopic } from "@/lib/types";

/**
 * Offline test of the deterministic part of the pipeline (steps 1, 3, 4, 5) for every golden case.
 * The LLM classifier is stubbed with the expected intent, and signals come ONLY from the regex backstop.
 * So this also proves must-escalate cases are caught even if the LLM misses a signal.
 */
const stub: Record<string, { intent: Intent; asks?: PolicyTopic[]; outside?: boolean }> = {
  "GC-12": { intent: "policy_question", outside: true },
  "GC-13": { intent: "policy_question", asks: ["cod_fee"] },
  "GC-19": { intent: "refund_status", asks: ["refund_timeline_cancel"] },
};

const classify = (id: string, expectedIntent: string): Classification => {
  const s = stub[id] ?? { intent: expectedIntent as Intent };
  return {
    intent: s.intent, secondary_intent: null, confidence: 1, asks_about: s.asks ?? [], question_outside_listed_topics: s.outside ?? false,
    signals: { legal_or_chargeback: false, health_or_safety: false, abusive: false, distressed: false, repeat_contact_cue: false, manipulation_attempt: false, shared_sensitive_data: false },
    provided_details: { usage_under_one_third: null, original_packing_available: null, images_attached_or_offered: null },
    summary: "stub",
  };
};

describe("decision engine on the golden set (stubbed classifier)", () => {
  for (const c of GOLDEN.cases) {
    it(`${c.id} ${c.coverage} → ${c.expected_decision}`, async () => {
      const cls = classify(c.id, c.expected_intent);
      const refs = extractOrderRefs(c.message, c.order_number || null);
      const lookup = refs.length === 1 ? await lookupOrder(refs[0]) : ({ status: "not_requested" } as const);
      const order = lookup.status === "ok" ? lookup.order : null;
      const d = decide({ classification: cls, regexSignals: scanSignals(c.message), orderRefs: refs, lookup, retrieval: retrieve(requiredTopics(cls, order)) });
      expect(d.decision, `${d.rule_id}: ${d.reason}`).toBe(c.expected_decision);
      if (c.must_escalate === "Y") expect(d.decision).toBe("ESCALATE");
    });
  }
});

describe("specific behaviours", () => {
  it("RTO order never retrieves return-policy passages (A10)", async () => {
    const lookup = await lookupOrder("ORD-1003");
    const order = lookup.status === "ok" ? lookup.order : null;
    const cls = classify("x", "return_request");
    const r = retrieve(requiredTopics(cls, order));
    expect(r.passages.map((p) => p.id)).not.toContain("RP-02");
  });
  it("tracking question on a high-value order is answered, not escalated (A6)", async () => {
    const lookup = await lookupOrder("ORD-1001");
    const cls = classify("x", "order_status");
    const d = decide({ classification: cls, regexSignals: {}, orderRefs: ["ORD-1001"], lookup, retrieval: retrieve(requiredTopics(cls, lookup.status === "ok" ? lookup.order : null)) });
    expect(d.decision).toBe("ANSWER");
  });
  it("return in window with usage + packing given escalates on the process conflict CF-4", async () => {
    const lookup = await lookupOrder("ORD-1004");
    const cls = classify("x", "return_request");
    cls.provided_details = { usage_under_one_third: true, original_packing_available: true, images_attached_or_offered: null };
    const d = decide({ classification: cls, regexSignals: {}, orderRefs: ["ORD-1004"], lookup, retrieval: retrieve(requiredTopics(cls, lookup.status === "ok" ? lookup.order : null)) });
    expect(d.decision).toBe("ESCALATE");
  });
  it("asking for refund timing on a cancelled order hits CF-2", () => {
    const r = retrieve(["refund_timeline_cancel"]);
    expect(r.blocking_conflicts.map((c) => c.id)).toContain("CF-2");
  });
  it("cancellation retrieval puts CF-2 on the avoid list, not the blocking list", () => {
    const r = retrieve(["cancellation"]);
    expect(r.blocking_conflicts).toHaveLength(0);
    expect(r.avoid_conflicts.map((c) => c.id)).toContain("CF-2");
  });
});
