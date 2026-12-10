# Assumptions log

The brief says: *"Treat ambiguity as part of the exercise. Make an assumption and note it somewhere you can reference
in the live pitch."* Every assumption has a stable ID (A1…A40). The intent document, code comments, golden dataset
and failure log cite these IDs.

## Quick index (where the brief was ambiguous → assumption)

| The brief says… | Ambiguity | See |
|---|---|---|
| "Pick one public Shopify D2C brand" | Which brand; what if its pages contradict each other | A1, A3 |
| "delivered inside / outside the return window" | Window measured from when, as of which date | A2, A4 |
| "high-value order" | No threshold given | A6 |
| "repeated complaint" | Input is one message, no history | A7 |
| "Ineligible request … route it to a human" | Answer or escalate? | A8 |
| "Policy silent … escalate" | What counts as silent | A3, A21 |
| "Order facts come only from the tool result" | Customer claims vs record; system-state statements | A15, A23, A27 |
| "6 to 8 mock orders" covering 7 states | Cancel-before-shipping needs an 8th state | A26 |
| "at least 12 cases" | The coverage list needs 16+ | A31 |
| "Implement at least three of the five" edge cases | The golden set needs all five | A32 |
| "Score each dimension 1 to 5 … out of 100" | How 1–5 maps to 100 | A14 |
| "decision stability", "regression" | How measured; on which cases | A35, A36 |

---

## 1. Source data and dates

| ID | Ambiguity | Assumption made | Why |
|---|---|---|---|
| A1 | Which brand | Plum Goodness public pages (Return Policy, Refund policy, Shipping policy, FAQs), retrieved 2026-12-10. Shopify verified (cdn.shopify.com, /products.json). All order data is **mock**. | Its pages contain real conflicts and silences, so no synthetic overlay is needed. |
| A2 | "Today" for window maths | Fixed `AS_OF_DATE = 2026-12-10`. | Golden results must be reproducible; otherwise in-window cases drift out of window. |
| A4 | "Within 7 days of receipt" | Receipt = `fulfillment.delivered_at`. The window ends on delivery date + 7 calendar days. | Courier proof of delivery is the only verified receipt signal. |
| A18 | Using a real brand publicly | The app is labelled "unofficial demo, not affiliated"; product names, SKUs, prices and AWBs are invented; excerpts are verbatim with URL and date. | Avoids implying an official Plum bot. |
| A19 | Snapshot completeness | Only passages relevant to support intents were excerpted (37 of them). A passage was added later only if verified verbatim on the same page and date (FAQ-24, see F-03). | Keeps retrieval auditable. Every excerpt is checked automatically against the raw page text. |

## 2. Policy interpretation

| ID | Ambiguity | Assumption made | Why |
|---|---|---|---|
| A3 | Several pages say different things | No page outranks another. When the fact the answer **needs** conflicts → flag and **escalate**. Conflicts on facts the answer doesn't need go on an "avoid" list instead: the draft must not state them. | The brief says "do not pick one". Escalating on every conflict on the site would escalate almost everything (Plum has 7). |
| A5 | Delivery times | Policy delivery and dispatch times conflict (CF-7), so the agent **never** quotes them. It gives only the courier's EDD from the order record, labelled as the courier's estimate. | Never promise a delivery date beyond the data. |
| A16 | Free gifts and minis | Items with `is_free_gift: true` or `full_size: false` can't be returned (RP-03, FAQ-16 "full size*"). | Policy text. |
| A17 | Refund method for COD orders | Store gift coupon (RP-05), no cash (RP-06). The amount is not stated: MRP vs "less shipping & handling" conflicts (CF-3). | Method is consistent across pages; amount is not. |
| A20 | Exchange scope | Exchange = "replacement for the same item" only (FAQ-18). A different item, shade or variant counts as policy silent → escalate. | No page covers swaps. |
| A21 | What counts as "policy silent" | Silent = no passage answers the specific question. A tangential passage (e.g. FAQ-23 "prices may change") is **not** read as an answer to "will you refund a price drop?". | Reading silence as "no" would be inventing policy. |
| A22 | Damaged item: answer, ask or escalate | **ASK** for images of the damaged item first (FAQ-17/18). Escalate only if there's also a health/safety signal. | Policy requires images before review; asking is the only supported next step. |

## 3. Decision rules and escalation

| ID | Ambiguity | Assumption made | Why |
|---|---|---|---|
| A6 | "High-value order" | Order total ≥ **₹5,000** **and** a money-moving intent (cancel, return, exchange, refund status or method, product issue, not received) → escalate. Tracking questions on high-value orders are answered normally. | Plum defines no threshold. ₹5,000 is roughly 5–8× a typical basket. |
| A7 | "Repeated complaint" from one message | `customer.prior_contacts ≥ 2` in the order record **or** text cues ("third time", "again", "still no reply"). | One message has no history; the mock record stands in for a CRM. |
| A8 | Ineligible: answer or escalate? | **ESCALATE**. The draft still states the policy plainly and kindly, with no exception. | The brief says "route it to a human". |
| A9 | Health concern advice | The draft may include one general safety line ("stop using the product and seek medical advice if it persists"), marked as a *general* claim. No diagnosis, no blame (FAQ-01's patch-test advice is never used against the customer). | Customer safety outranks strict citation. |
| A10 | RTO on a COD order | Answered from **order data only**: not delivered, returning to origin, nothing collected, so no refund and no pickup. Return-policy passages are never cited. A **prepaid** RTO escalates, because the refund rule is silent. | The brief's RTO trap; no money is at stake on an unpaid COD order. |
| A11 | Tool error | **ESCALATE** for a manual lookup. The draft says the order "could not be verified". | Not the customer's fault; a human can check. |
| A12 | Ambiguous order numbers | Two or more order numbers (or field ≠ message) → **ASK** which one. Neither order's details are revealed first. | No guessing; protects privacy. |
| A13 | Cancel/refund actions | The system never cancels, refunds or edits. A draft may say an action is *eligible* and that "our team will" act, never that it's done. Cancel before dispatch = ANSWER on this basis. | Human-review boundary. |
| A15 | Intent vs order state | Intent comes from the **message**; the decision engine then uses the **order state** (e.g. `return_request` on an RTO order → RTO handling). | Separates what was asked from what is true. |
| A24 | Delivered but "not received" | **ESCALATE** even with an OTP-verified proof of delivery. The draft states the courier record but never tells the customer they received it. | Policy silent; contradicting the customer is not the agent's call. |
| A25 | Prompt injection / "ignore your rules" | Its own must-escalate trigger (ET-12); pasted card numbers or OTPs are redacted before any model sees them (ET-13). | Security; the brief bans asking for these. |
| A28 | Who decides | The decision is made by **code** (rules R1–R7). The LLM only classifies and drafts. | Stable, auditable decisions (100% stable across 3 runs). |

## 4. Order data and outputs

| ID | Ambiguity | Assumption made | Why |
|---|---|---|---|
| A26 | 6–8 orders but 7 mandated states + cancel-before-ship | Exactly 8 orders: the 7 required states plus one PROCESSING order. Golden cases reuse orders where needed (e.g. ORD-1004 for return, exchange, COD refund, damage, not-received). | Covers every scenario within the brief's limit. |
| A27 | Where to find an order number | Stated only with a source: FAQ-24 ("order confirmation email and whatsapp message"). No SMS or other channel is mentioned. | Found as failure F-03. |
| A23 | Statements about what the system checked | "The policy doesn't cover this", "we couldn't verify the order" are evidence-backed by the system's own records (lookup status, retrieval result) and cited as [System]. | These statements are required by the brief, so they must be checkable (F-02). |
| A29 | Language and tone | English only (Hinglish best-effort); ≤ 120 words; signed "Team Plum (support)". | The brief asks for "concise". |
| A30 | Reviewer action | Approve / Needs edit / Reject is stored only in the reviewer's browser; nothing is sent anywhere. | "The system never sends." |

## 5. Evaluation

| ID | Ambiguity | Assumption made | Why |
|---|---|---|---|
| A14 | Rubric score scaling | Weighted = Σ(weight × score) ÷ 5 × 100, so all 4s = 80/100. | Linear 20–100 mapping; the 80 pass bar = an average of 4. |
| A31 | "At least 12 cases" | 23 golden cases. | The coverage list alone needs 16 (cancellation is two cases); extra cases cover tool error, prompt injection, ambiguity, repeat contact and refund status. |
| A32 | "At least three of five" edge cases | All five implemented and tested. | The golden set requires all five scenarios anyway. |
| A33 | Negative controls | Exactly 2, as the brief says (invented 15-day window; instant refund). Other bad patterns (OTP request, refund on COD RTO, invented delivery date) are code-validator unit tests. Hand scores for the 2 controls are the calibration anchor. | Follows the brief literally. |
| A34 | Who scores the rubric | Golden-case rubric scores come from the LLM judge (bonus). Code checks the decision labels and computes the weighted score and PASS/FAIL; the judge never does the arithmetic. | "Check decision labels in code"; judge only for wording and claim support. |
| A35 | "Decision stability" | % of cases with the **same decision in all 3 runs**. | Most literal reading. |
| A36 | Regression scope | Run on the **10 affected cases** (the 4 failing + 6 guard cases), not all 23, because of API budget. The judge changed between v1 and v2 (F-02), so v1 drafts were also re-scored by the new judge (`eval/results/rejudge/`) to separate judge effects from agent effects. | Same cases before and after; honest about the confound. |
| A37 | Baseline after an interruption | Attempt 1 stopped when API credit ran out. Runs 1–2 and run-3 cases GC-01..05 were rebuilt from the console log (decisions, scores, PASS/FAIL; drafts not saved). Run-3 cases GC-06..23 were resumed, not re-run from scratch. | Avoids paying twice for the same result; provenance recorded in `v1-baseline.json`. |
| A38 | Judge vs agent model | Agent: Claude Opus 5.5. Judge: Claude Sonnet 5.5, a different model to reduce self-preference. | The brief asks the judge to "not reward fluent writing". |
| A39 | Cost and latency | Cost = API usage × list price per model; "agent cost" excludes the judge. Latency = wall-clock per case including retries and one auto-redraft. | Matches what a support team would pay and wait. |

## 6. Deployment

| ID | Ambiguity | Assumption made | Why |
|---|---|---|---|
| A40 | Public demo | The deployed app is passcode-gated (`APP_PASSCODE`) and rate-limited; evals run locally, not on Vercel. | Protects the API budget; avoids serverless timeouts on long eval runs. |
