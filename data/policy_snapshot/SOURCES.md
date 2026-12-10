# Policy snapshot: sources

**Brand:** Plum Goodness (plumgoodness.com), an Indian skincare and personal-care D2C brand.
**Shopify check (2026-12-10):** the homepage source references `cdn.shopify.com`, and `/products.json` returns HTTP 200.
**Disclaimer:** unofficial snapshot made for an assignment. Not affiliated with Plum. Only public pages were used. Order data is entirely **mock**.

| Page code | Page | URL | Retrieved on | Raw copy |
|---|---|---|---|---|
| RP | Return Policy (page) | https://plumgoodness.com/pages/return-policy | 2026-12-10 | `raw_html/plum_pages_return-policy.{html,txt}` |
| RF | Refund policy (Shopify policy) | https://plumgoodness.com/policies/refund-policy | 2026-12-10 | `raw_html/plum_policies_refund-policy.{html,txt}` (same text as RP) |
| SP | Shipping policy (Shopify policy) | https://plumgoodness.com/policies/shipping-policy | 2026-12-10 | `raw_html/plum_policies_shipping-policy.{html,txt}` |
| FAQ | FAQs, Help Centre | https://plumgoodness.com/pages/faqs | 2026-12-10 | `raw_html/plum_pages_faqs.{html,txt}` |

## How the snapshot was built
1. Downloaded each page's HTML, stripped scripts and styles, and saved the plain text (`*.txt`).
2. Copied the relevant passages **verbatim** into `passages.json`, each with an ID (`RP-xx`, `SP-xx`, `FAQ-xx`), section heading, URL, retrieval date and retrieval tags.
3. Checked automatically that every excerpt is an exact substring of its page text: 37 of 37 match (FAQ-24 added after the v1 baseline, see F-03).
4. Logged the **real conflicts between Plum's own pages** (CF-1 to CF-7) and the **known silences**. Because the real pages already conflict, **no synthetic overlay was needed**.

## Conflict register (real, found on the live pages)
| ID | Topic | Pages | What differs |
|---|---|---|---|
| CF-1 | COD fee | SP-01 vs FAQ-04 / FAQ-05 | "no additional charge" vs "extra Rs. 75" |
| CF-2 | Refund timeline for a cancelled order | FAQ-12 vs FAQ-20 | "5-7 days" vs "3-5 workings days" |
| CF-3 | Refund amount on a return | RP-05 vs FAQ-17 | "less shipping & handling" vs "equivalent to the product's MRP" |
| CF-4 | How to raise a return | RP-04 vs FAQ-17 | email, then an advisor calls, vs the portal with images |
| CF-5 | Address change | FAQ-07 vs FAQ-08 | "within 12 hours" vs "do not accept" |
| CF-6 | Invoice | SP-05 vs FAQ-10 | emailed vs hardcopy in the box |
| CF-7 | Dispatch and transit time | SP-02, FAQ-02, FAQ-09, FAQ-11, FAQ-13, FAQ-14 | six different promises |
