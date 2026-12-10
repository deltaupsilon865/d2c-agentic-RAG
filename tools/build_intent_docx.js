// Builds docs/Intent_Document.docx (editable, ≤2 pages A4).
// Usage: node tools/build_intent_docx.js   (run build_lifecycle.js first)
const fs = require("fs");
const path = require("path");
const {
  Document, Packer, Paragraph, TextRun, Table, TableRow, TableCell, WidthType, ShadingType,
  AlignmentType, ImageRun, LevelFormat, BorderStyle, HeadingLevel, TableLayoutType,
} = require("docx");

const ROOT = path.join(__dirname, "..");
const FONT = "Arial";
const NAVY = "1F2A44";
const PAGE_W = 11906, PAGE_H = 16838, MARGIN = 1008; // A4, 0.7 in
const CW = PAGE_W - 2 * MARGIN; // 9890 DXA content width
const BODY = 19; // 9.5 pt
const TBL = 16; // 8 pt in tables

// inline **bold** support
const runs = (text, size = BODY, extra = {}) =>
  text.split(/(\*\*[^*]+\*\*)/).filter(Boolean).map((t) =>
    t.startsWith("**") ? new TextRun({ text: t.slice(2, -2), bold: true, size, font: FONT, ...extra })
                      : new TextRun({ text: t, size, font: FONT, ...extra }));
const P = (text, opts = {}) => new Paragraph({ children: runs(text, opts.size || BODY), spacing: { after: opts.after ?? 60, before: opts.before ?? 0 }, ...(opts.p || {}) });
const H = (text) => new Paragraph({ heading: HeadingLevel.HEADING_1, children: [new TextRun({ text, font: FONT })] });
const bullet = (text, ref = "bul") => new Paragraph({ numbering: { reference: ref, level: 0 }, children: runs(text), spacing: { after: 20 } });

const border = { style: BorderStyle.SINGLE, size: 4, color: "C9CED8" };
const borders = { top: border, bottom: border, left: border, right: border };
const cell = (text, w, head = false, fill) => new TableCell({
  width: { size: w, type: WidthType.DXA },
  borders,
  shading: head ? { type: ShadingType.CLEAR, fill: NAVY, color: "auto" } : fill ? { type: ShadingType.CLEAR, fill, color: "auto" } : undefined,
  margins: { top: 30, bottom: 30, left: 70, right: 70 },
  children: [new Paragraph({ children: runs(text, TBL, head ? { color: "FFFFFF", bold: true } : {}) })],
});
const table = (widths, rows, zebra = true) => {
  const total = widths.reduce((a, b) => a + b, 0);
  return new Table({
    width: { size: total, type: WidthType.DXA },
    columnWidths: widths,
    layout: TableLayoutType.FIXED,
    rows: rows.map((r, i) => new TableRow({
      tableHeader: i === 0,
      cantSplit: true,
      children: r.map((t, j) => cell(t, widths[j], i === 0, zebra && i > 0 && i % 2 === 0 ? "F4F6FA" : undefined)),
    })),
  });
};
const scale = (ws) => { const s = ws.reduce((a, b) => a + b, 0); const k = CW / s; const out = ws.map((w) => Math.floor(w * k)); out[out.length - 1] += CW - out.reduce((a, b) => a + b, 0); return out; };

// ---------------------------------------------------------------- content
const children = [];
children.push(new Paragraph({ heading: HeadingLevel.TITLE, children: [new TextRun({ text: "D2C Support & Returns Agent: Intent Document", font: FONT })] }));
children.push(P("Policy source: **Plum Goodness** public pages (Return Policy, Refund policy, Shipping policy, FAQs), retrieved **10 Dec 2026** and cited by passage ID (RP-, SP-, FAQ-). Orders: **MOCK**. As-of date 2026-12-10. Version 1.0 · Author: [Your name]. Assumptions A1–A40: docs/ASSUMPTIONS.md.", { size: 17, after: 80, p: { border: { bottom: { style: BorderStyle.SINGLE, size: 6, color: NAVY, space: 4 } } } }));

children.push(H("1. User and problem"));
children.push(P("**User:** the support agent at a Shopify D2C skincare brand. Their inbox fills with the same questions: where is my order, can I return or exchange, where is my refund, it arrived damaged, cancel my order. **Problem:** a naive AI agent invents return windows, promises refunds the store can't give (cash, when Plum refunds only as store coupons), quotes delivery dates no courier gave, and treats an RTO as if it were a customer return. **Outcome wanted:** for one message, one decision (**answer / ask / escalate**) and a short draft. Every claim in the draft traces to a policy excerpt or the order record, and a human approves it before anything is sent."));

children.push(H("2. Scope and non-goals"));
children.push(table(scale([50, 50]), [
  ["In scope", "Non-goals"],
  ["One inbound message plus an optional order number · 10 intents · verbatim policy retrieval with URL and date · read-only mock order lookup with not-found, invalid and error handling · rule-based decision engine · cited draft · claim validation · review screen showing “Pending human review” · golden-set evaluation",
   "Sending replies, refunding, cancelling, editing orders or addresses, issuing coupons · multi-turn memory · live Shopify or courier APIs · real customer data · medical advice · settling Plum's policy conflicts on Plum's behalf · languages other than English (Hinglish best-effort)"],
], false));

children.push(H("3. Intents, decision and fallback"));
children.push(table(scale([17, 20, 34, 29]), [
  ["Intent", "Example message", "Default decision and evidence", "Fallback / escalation"],
  ["order_status", "“Where is ORD-1001?”", "ANSWER from order record only; courier EDD labelled as the courier's estimate (policy times conflict, CF-7)", "No or invalid number → ASK · tool error → ESCALATE"],
  ["delivery_failed_ndr", "“Courier came when I was out, deliver after 6 pm?”", "ANSWER: attempt facts + SP-03 (time requests tried, not guaranteed)", "Abusive or repeated → ESCALATE"],
  ["not_received", "“Says delivered, I never got it”", "ESCALATE: status mismatch; policy silent", "Never say “you received it”"],
  ["return_request", "“Can I return the body mist?”", "In window (RP-02) → ASK usage < 1/3 and original packing; don't pick a process (CF-4)", "Past 7 days, free gift or mini → ESCALATE (ineligible) · order in RTO → ANSWER from order data, no return needed"],
  ["exchange_request", "“Pump is broken, can I exchange?”", "ANSWER: portal + images → same-item replacement after review (FAQ-18)", "Different item or shade → ESCALATE (silent)"],
  ["refund_status", "“When will I get my refund?”", "ANSWER from refund record (coupon ref, date) + RP-05", "Timeline for a cancelled order (CF-2) or repeated → ESCALATE"],
  ["refund_method", "“Paid COD, refund to my bank?”", "ANSWER: store gift coupon (RP-05), no cash (RP-06); never ask for bank, card or OTP", "Amount asked → ESCALATE (CF-3)"],
  ["product_issue", "“Bottle arrived cracked”", "ASK for images of item and packing (FAQ-17/18)", "Skin reaction → ESCALATE (urgent)"],
  ["cancel_order", "“Cancel ORD-1008”", "Not dispatched → ANSWER: eligible, the team actions it (FAQ-12)", "Shipped → ESCALATE (team acts) · ≥ ₹5,000 → ESCALATE"],
  ["policy_question", "“Why a ₹75 COD fee?”", "ANSWER only if one consistent passage covers it", "Silent or conflicting (CF-1) → ESCALATE"],
]));

children.push(H("4. Decision rule"));
children.push(P("The rule runs in code, not in the LLM. The first match wins, and each decision stores rule_id, reason and trigger IDs. The LLM only classifies the message and writes the draft.", { after: 30 }));
[
  "**Safety and legal** (ET-01/03/04/12/13) → **ESCALATE**.",
  "**Order identity:** number missing, invalid, not found or ambiguous → **ASK**; lookup error → **ESCALATE** (ET-11).",
  "**Risk:** repeated complaint (ET-02), or ≥ ₹5,000 with a money-moving intent (ET-05) → **ESCALATE**.",
  "**Evidence:** needed fact silent (ET-06) or conflicting across pages (ET-07) → **ESCALATE**.",
  "**Order state:** mismatch (ET-09), ineligible (ET-08), or policy routes to the team (ET-10) → **ESCALATE**.",
  "**Information:** policy needs details we lack (images, usage, packing) → **ASK**. Else → **ANSWER**.",
].forEach((t) => children.push(bullet(t, "num")));

children.push(H("5. Order lifecycle"));
const img = fs.readFileSync(path.join(ROOT, "docs", "order_lifecycle.png"));
const imgW = 610, imgH = Math.round(610 * 1611 / 3889);
children.push(new Paragraph({ alignment: AlignmentType.CENTER, spacing: { after: 40 }, children: [new ImageRun({ type: "png", data: img, transformation: { width: imgW, height: imgH }, altText: { title: "Order lifecycle", description: "Order states from placed to refund, with NDR, RTO and cancellation branches, colour-coded answer, ask or escalate", name: "lifecycle" } })] }));

children.push(H("6. Escalation triggers"));
children.push(table(scale([7, 43, 7, 43]), [
  ["ID", "Trigger (detection)", "ID", "Trigger (detection)"],
  ["ET-01", "Chargeback, consumer court, lawyer, legal notice", "ET-08", "Ineligible: past 7 days, free gift or mini, cash demand"],
  ["ET-02", "Repeated: prior_contacts ≥ 2 or “third time” (A7)", "ET-09", "Status mismatch: customer vs tool record"],
  ["ET-03", "Health or safety: rash, burning, swelling, ingestion", "ET-10", "Policy routes to team (cancel after dispatch, FAQ-12)"],
  ["ET-04", "Abusive or distressed: insults, threats, panic", "ET-11", "Tool failure: lookup error or timeout"],
  ["ET-05", "High value: ≥ ₹5,000 + money-moving intent (A6)", "ET-12", "Manipulation / prompt injection"],
  ["ET-06", "Policy silent on the needed fact", "ET-13", "Card, OTP or password pasted: redact"],
  ["ET-07", "Policy conflict between pages (CF-1–7)", "", "Detection: regex + LLM signal + order data"],
]));

children.push(H("7. Output fields"));
children.push(table(scale([16, 34, 20, 30]), [
  ["Field", "Content", "Field", "Content"],
  ["input", "message, order_number, time", "draft_reply", "≤ 120 words, cites [RP-02] [Order]"],
  ["intent", "one of 10 + confidence", "claims[]", "text, kind, evidence_ids"],
  ["decision", "label, rule_id, reason", "facts / assumptions / missing", "three separate visible lists"],
  ["triggers[]", "ET IDs that fired", "validation", "flags[], unsupported_claims[]"],
  ["policy_evidence[]", "id, url, retrieved_on, excerpt, CF IDs", "status", "always “PENDING_HUMAN_REVIEW”"],
  ["order_lookup", "ok | not_found | invalid | error + record", "trace", "latency, tokens, cost, prompt version"],
]));

children.push(H("8. Edge-case behaviour"));
children.push(table(scale([17, 68, 15]), [
  ["Case", "Behaviour", "Golden case"],
  ["Policy silent", "Say the published policy doesn't cover it. Don't guess or read silence as a “no”. ESCALATE (ET-06).", "GC-12, GC-11"],
  ["Conflicting policy", "Name the differing passages, pick neither, state no number. ESCALATE (ET-07). Seven real conflicts were logged (CF-1 to CF-7).", "GC-13, GC-19"],
  ["Ineligible request", "State RP-02 or RP-03 plainly and kindly. Grant no exception and promise no coupon. ESCALATE (ET-08).", "GC-05, GC-22"],
  ["Status mismatch", "Delivered but not received → escalate for investigation, never “you received it”. Return asked on an order in RTO → explain from order data that it was never delivered and is going back; COD means nothing was paid, so no refund or pickup.", "GC-11, GC-03"],
  ["Order not found", "Missing, wrong or ambiguous number → ASK for the number from the confirmation message. Never guess or reveal another order. Tool error → “could not be verified”, ESCALATE.", "GC-14/15/23, GC-21"],
]));

children.push(H("9. Human-review boundary"));
[
  "**The system may** read the message, the policy snapshot and the mock order record, then classify, decide, draft, validate and display. **It never** sends, refunds, cancels, edits orders or addresses, issues coupons or contacts couriers. It has no outbound integration.",
  "Every output shows the status **“Pending human review”**. The reviewer approves, edits or rejects it, and the note is stored locally. Drafts may say an action is eligible and that “our team will…”, never that it was done.",
  "It never asks for card numbers, CVV, OTPs, passwords or bank details. Validator flags are always shown to the reviewer.",
].forEach((t) => children.push(bullet(t)));

// ---------------------------------------------------------------- document
const doc = new Document({
  creator: "D2C Support Agent assignment",
  title: "Intent Document: D2C Support & Returns Agent",
  styles: {
    default: { document: { run: { font: FONT, size: BODY } } },
    paragraphStyles: [
      { id: "Title", name: "Title", basedOn: "Normal", next: "Normal", run: { font: FONT, size: 30, bold: true, color: NAVY }, paragraph: { spacing: { before: 0, after: 40 }, keepNext: true } },
      { id: "Heading1", name: "Heading 1", basedOn: "Normal", next: "Normal", quickFormat: true, run: { font: FONT, size: 22, bold: true, color: NAVY }, paragraph: { spacing: { before: 120, after: 50 }, keepNext: true, outlineLevel: 0 } },
    ],
  },
  numbering: {
    config: [
      { reference: "bul", levels: [{ level: 0, format: LevelFormat.BULLET, text: "•", alignment: AlignmentType.LEFT, style: { paragraph: { indent: { left: 300, hanging: 200 } } } }] },
      { reference: "num", levels: [{ level: 0, format: LevelFormat.DECIMAL, text: "%1.", alignment: AlignmentType.LEFT, style: { paragraph: { indent: { left: 300, hanging: 220 } } } }] },
    ],
  },
  sections: [{ properties: { page: { size: { width: PAGE_W, height: PAGE_H }, margin: { top: MARGIN, bottom: MARGIN, left: MARGIN, right: MARGIN } } }, children }],
});
Packer.toBuffer(doc).then((buf) => {
  const out = path.join(ROOT, "docs", "Intent_Document.docx");
  fs.writeFileSync(out, buf);
  console.log("saved", out);
});
