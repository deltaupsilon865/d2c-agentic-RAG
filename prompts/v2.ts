/**
 * Prompt set v2: fixes found in the v1 baseline (docs/FAILURES.md F-02).
 * v1 drafts in ASK cases added details no passage supports ("find it in your confirmation email or SMS",
 * "photos of the packaging"). v2 restricts ASK drafts to the listed items, and only describes where to find things
 * when a passage says so. Pairs with a retrieval change: FAQ-24 (order confirmation email + WhatsApp) is retrieved
 * whenever the decision asks for an order number.
 */
import { PROMPTS_V1 } from "./v1";

const V2_RULES = `
ADDITIONAL RULES (v2)
11. ASK decisions: ask for exactly the items in missing_info_to_ask_for. Do not add extra items (e.g. packaging photos,
    receipts) or channels (SMS, phone) that no passage mentions. If you say where the customer can find something,
    cite the passage that says so (e.g. [FAQ-24] for the order confirmation email and WhatsApp message).
12. Statements about what the system checked ("the policy pages don't cover this", "we couldn't verify the order")
    are allowed only when the decision block says so (policy_silent, lookup status); cite them as [System].
13. Links: you may give a portal link only if it is shown with the passage; cite that passage.`;

export const PROMPTS_V2 = {
  ...PROMPTS_V1,
  DRAFTER_SYSTEM: PROMPTS_V1.DRAFTER_SYSTEM.replace("\nOUTPUT\n", `${V2_RULES}\n\nOUTPUT\n`).replace(
    'evidence_ids\n  (passage IDs, or "ORDER" for order-record facts)',
    'evidence_ids\n  (passage IDs, "ORDER" for order-record facts, or "SYSTEM" for system-state statements)',
  ),
};
