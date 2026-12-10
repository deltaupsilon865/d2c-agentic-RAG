# Assumptions log

The assignment says to "treat ambiguity as part of the exercise". Each assumption has an ID so it can be cited in the live pitch.

| ID | Ambiguity | Assumption made | Why |
|---|---|---|---|
| A1 | Which brand | Plum Goodness public pages (RP, RF, SP, FAQ), retrieved 2026-12-10. All order data is **mock**. | Shopify confirmed. Its pages contain real conflicts and silences, so no synthetic overlay is needed. |
| A2 | "Today" for window maths | A fixed `AS_OF_DATE = 2026-12-10`. | Golden results must be reproducible. Otherwise in-window cases drift out of window. |
| A3 | Several pages say different things | No page outranks another. When the fact needed for the answer conflicts → flag and **escalate** (assignment §6). Conflicts on facts the answer doesn't need are ignored. | The assignment says "do not pick one". Escalating on every conflict on the site would escalate almost everything. |
| A4 | "Within 7 days of receipt" | Receipt = `fulfillment.delivered_at` in the order record. The window ends on delivery date + 7 calendar days. | Courier proof of delivery is the only verified receipt signal. |
| A5 | Delivery times | Policy delivery and dispatch times conflict (CF-7), so the agent **never** quotes them. It gives only the courier's EDD from the order record, labelled as the courier's estimate. | Rule: never promise a delivery date beyond the data. |
| A6 | "High-value order" | Order total ≥ **₹5,000** **and** a money-moving intent (cancel, return, refund, product issue, not received) → escalate. Tracking questions on high-value orders are answered normally. | Plum defines no threshold. ₹5,000 is roughly 5–8× a typical Plum basket. |
| A7 | "Repeated complaint" from a single message | Triggered by `customer.prior_contacts ≥ 2` in the order record **or** text cues ("third time", "again", "still no reply"). | The input is a single message, so history comes from the CRM-like field in the mock data. |
| A8 | Ineligible request: answer or escalate? | Decision = **ESCALATE**. The draft still states the policy plainly and kindly and grants no exception. | The assignment says "route it to a human". |
| A9 | Health concern advice | The draft may include one general safety line ("please stop using the product and seek medical advice if it persists"). It's marked as a *general* claim, not a policy claim. | Customer safety outranks strict citation. No diagnosis, no blame. |
| A10 | RTO on a COD order | Answered from **order data only**: not delivered, returning to origin, no payment collected → nothing to refund, no pickup needed. Return-policy passages must not be cited. | This is the trap in the assignment: an RTO is not a customer return. |
| A11 | Tool error | Decision = **ESCALATE** (manual lookup). The draft says the order "could not be verified". | It isn't the customer's fault. A human can check the order manually. |
| A12 | Ambiguous order numbers | Ask the customer to confirm. Don't reveal either order's details until they do. | No guessing. Also protects privacy. |
| A13 | Cancel or refund actions | The system never cancels, refunds or edits. A draft may say an order is *eligible* and that the team will action it. | Human-review boundary (§4.7). |
| A14 | Rubric score scaling | Weighted score = Σ(weight × score) ÷ 5 × 100, so all 4s = 80/100. | 1–5 maps linearly onto 20–100, and the pass bar of 80 then equals an average of 4. |
| A15 | Intent vs order state | The intent is classified from the **message**. The decision engine then uses the **order state** (e.g. intent `return_request` + state `RTO_IN_TRANSIT` → RTO handling). | This keeps "what the customer asked" separate from "what is true". |
| A16 | Free gifts and minis | Items with `is_free_gift: true` or `full_size: false` can't be returned (RP-03, FAQ-16 "full size*"). | Policy text. |
| A17 | Refund method for COD orders | Store gift coupon (RP-05) and no cash (RP-06). The amount isn't stated, because the pages conflict on it (CF-3). | Method is consistent across pages; the amount is not. |
