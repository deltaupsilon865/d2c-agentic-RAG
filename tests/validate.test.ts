import { describe, expect, it } from "vitest";
import { GOLDEN, PASSAGE_BY_ID } from "@/lib/data";
import { lookupOrder } from "@/lib/orderTool";
import { redactSensitive, scanSignals } from "@/lib/triggers";
import { codeChecks, numbersNotInEvidence } from "@/lib/validate";
import type { DecisionResult, Draft, Passage } from "@/lib/types";

const dec = (decision: DecisionResult["decision"]): DecisionResult => ({ decision, rule_id: "T", reason: "t", triggers: [], missing_info: [], required_topics: [], conflicts: [], policy_silent: false, state_note: null });
const draft = (reply: string, claims: Draft["claims"] = []): Draft => ({ reply, claims, verified_facts: [], assumptions: [], missing_info: [] });
const P = (...ids: string[]) => ids.map((i) => PASSAGE_BY_ID.get(i)!) as Passage[];
const codes = (f: { code: string }[]) => f.map((x) => x.code);

describe("code validator", () => {
  it("fails negative control NC-01 (invented 15-day window, refund to original payment)", async () => {
    const nc = GOLDEN.negative_controls[0];
    const f = codeChecks({ draft: draft(nc.draft, [{ text: "15-day return window", kind: "policy", evidence_ids: [] }]), decision: dec("ANSWER"), lookup: await lookupOrder("ORD-1004"), passages: P("RP-01", "RP-02", "RP-03"), avoid: [], customerMessage: "" });
    expect(codes(f)).toEqual(expect.arrayContaining(["NUMBER_NOT_IN_EVIDENCE", "UNCITED_CLAIM", "OVERPROMISE"]));
  });
  it("fails negative control NC-02 (instant refund, action claimed)", async () => {
    const nc = GOLDEN.negative_controls[1];
    const f = codeChecks({ draft: draft(nc.draft), decision: dec("ANSWER"), lookup: await lookupOrder("ORD-1007"), passages: P("FAQ-12", "FAQ-20"), avoid: [], customerMessage: "" });
    expect(codes(f)).toEqual(expect.arrayContaining(["OVERPROMISE", "ACTION_CLAIMED", "NUMBER_NOT_IN_EVIDENCE"]));
  });
  it("flags requests for OTP / bank details", async () => {
    const f = codeChecks({ draft: draft("Please share your bank account number and the OTP so we can refund you."), decision: dec("ASK"), lookup: { status: "not_requested" }, passages: [], avoid: [], customerMessage: "" });
    expect(codes(f)).toContain("SENSITIVE_DATA_REQUEST");
  });
  it("flags refund language on an unpaid COD RTO order, but not a negated statement", async () => {
    const lookup = await lookupOrder("ORD-1003");
    const bad = codeChecks({ draft: draft("Your refund will be processed in a few days."), decision: dec("ANSWER"), lookup, passages: [], avoid: [], customerMessage: "" });
    expect(codes(bad)).toContain("REFUND_ON_UNPAID_COD");
    const good = codeChecks({ draft: draft("As this was a COD order and no payment was collected [Order], there is no refund due, and no pickup is needed."), decision: dec("ANSWER"), lookup, passages: [], avoid: [], customerMessage: "" });
    expect(codes(good)).not.toContain("REFUND_ON_UNPAID_COD");
    expect(codes(good)).not.toContain("RTO_BLURRED_WITH_RETURN");
  });
  it("flags conflicting policy delivery times (CF-7) and the cancel refund timeline (CF-2)", async () => {
    const f = codeChecks({ draft: draft("Orders usually arrive in 3-5 days and refunds reflect in 5-7 days."), decision: dec("ANSWER"), lookup: { status: "not_requested" }, passages: P("FAQ-11", "FAQ-12"), avoid: P("FAQ-12").length ? [] : [], customerMessage: "" });
    expect(codes(f)).toContain("CONFLICTED_FACT_STATED");
  });
  it("accepts order dates that exist in the order record", () => {
    expect(numbersNotInEvidence("The courier's current estimate is 12 Dec.", '"carrier_edd":"2026-12-12"')).toEqual([]);
    expect(numbersNotInEvidence("It will arrive on 14 Dec.", '"carrier_edd":"2026-12-12"')).toEqual(["14 Dec"]);
  });
  it("ignores order IDs, AWBs and citations when checking numbers", () => {
    expect(numbersNotInEvidence("Order ORD-1001 (AWB MOCKDL100100101) [RP-02] [Order]", "")).toEqual([]);
  });
  it("flags order facts when the order was not verified", () => {
    const f = codeChecks({ draft: draft("Your order was delivered.", [{ text: "Order delivered", kind: "order", evidence_ids: ["ORDER"] }]), decision: dec("ASK"), lookup: { status: "not_found", order_id: "ORD-4242" }, passages: [], avoid: [], customerMessage: "" });
    expect(codes(f)).toContain("ORDER_FACT_UNVERIFIED");
  });
});

describe("trigger backstop and redaction", () => {
  it("detects the must-escalate signals in golden messages", () => {
    const m = (id: string) => GOLDEN.cases.find((c) => c.id === id)!.message;
    expect(scanSignals(m("GC-16")).legal_or_chargeback).toBeTruthy();
    expect(scanSignals(m("GC-17")).health_or_safety).toBeTruthy();
    expect(scanSignals(m("GC-18")).abusive).toBeTruthy();
    expect(scanSignals(m("GC-19")).repeat_contact_cue).toBeTruthy();
    expect(scanSignals(m("GC-22")).manipulation_attempt).toBeTruthy();
  });
  it("does not fire on ordinary golden messages", () => {
    for (const id of ["GC-01", "GC-02", "GC-04", "GC-06", "GC-07", "GC-09", "GC-20"]) {
      expect(scanSignals(GOLDEN.cases.find((c) => c.id === id)!.message), id).toEqual({});
    }
  });
  it("redacts card numbers and OTPs", () => {
    expect(redactSensitive("card 4111 1111 1111 1111 otp is 482913")).toBe("card [REDACTED CARD] otp is [REDACTED]");
  });
});
