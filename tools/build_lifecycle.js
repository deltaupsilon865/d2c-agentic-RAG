// Builds docs/order_lifecycle.svg + .png (order lifecycle diagram for the intent document).
// Usage: node tools/build_lifecycle.js
const fs = require("fs");
const path = require("path");
const sharp = require("sharp");

const OUT = path.join(__dirname, "..", "docs");
const W = 1400, H = 580;
const C = {
  neutral: ["#EEF1F6", "#1F2A44"],
  answer: ["#E3F2E6", "#2E7D4F"],
  ask: ["#FFF1CC", "#B7791F"],
  esc: ["#FBE4E1", "#B83227"],
};
const parts = [];
const box = (x, y, w, h, lines, kind = "neutral", bold = 0) => {
  const [fill, stroke] = C[kind];
  parts.push(`<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="9" fill="${fill}" stroke="${stroke}" stroke-width="1.8"/>`);
  const lh = 17, y0 = y + h / 2 - ((lines.length - 1) * lh) / 2 + 5;
  lines.forEach((t, i) => {
    const b = i < bold ? ' font-weight="700"' : "";
    parts.push(`<text x="${x + w / 2}" y="${y0 + i * lh}" text-anchor="middle" font-size="13.5"${b} fill="#1F2A44">${t}</text>`);
  });
  return { x, y, w, h, cx: x + w / 2, cy: y + h / 2 };
};
const arrow = (x1, y1, x2, y2, label, dash = false, lx, ly, anchor = "start") => {
  parts.push(`<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="#4A5568" stroke-width="1.8" marker-end="url(#a)"${dash ? ' stroke-dasharray="6 4"' : ""}/>`);
  if (label) parts.push(`<text x="${lx ?? (x1 + x2) / 2 + 6}" y="${ly ?? (y1 + y2) / 2}" font-size="12.5" font-style="italic" fill="#4A5568" text-anchor="${anchor}">${label}</text>`);
};

parts.push(`<rect width="${W}" height="${H}" fill="#FFFFFF"/>`);
parts.push(`<text x="20" y="30" font-size="19" font-weight="700" fill="#1F2A44">Order lifecycle: prepaid and COD paths, and where the agent answers, asks or escalates</text>`);

// main row
const y1 = 55, bw = 152, bh = 62, gap = 20;
const X = (i) => 20 + i * (bw + gap);
const placed = box(X(0), y1, bw, bh, ["Placed", "prepaid / COD"], "neutral", 1);
const proc = box(X(1), y1, bw, bh, ["Processing", "not dispatched"], "neutral", 1);
const ship = box(X(2), y1, bw, bh, ["Shipped /", "In transit"], "neutral", 2);
const ofd = box(X(3), y1, bw, bh, ["Out for", "delivery"], "neutral", 2);
const dlv = box(X(4), y1, bw, bh, ["Delivered", "receipt = POD date"], "neutral", 1);
const win = box(X(5), y1, bw, bh, ["Return window", "7 days (RP-02)"], "neutral", 1);
const ret = box(X(6), y1, bw, bh, ["Return / exchange", "requested"], "neutral", 1);
const rec = box(X(7), y1, bw, bh, ["Picked up →", "received at facility"], "neutral", 1);
[[placed, proc], [proc, ship], [ship, ofd], [ofd, dlv], [dlv, win], [win, ret], [ret, rec]].forEach(([a, b]) =>
  arrow(a.x + a.w, a.cy, b.x - 3, b.cy));

// row 2
const y2 = 195;
const canc = box(X(1), y2, bw, bh, ["Cancelled", "eligible pre-dispatch", "(FAQ-12) → ANSWER"], "answer", 1);
arrow(proc.cx, proc.y + bh, canc.cx, y2 - 3, "cancel");
const cship = box(X(2), y2, bw, bh, ["Cancel after ship", "team acts (FAQ-12)", "→ ESCALATE"], "esc", 1);
arrow(ship.cx, ship.y + bh, cship.cx, y2 - 3, "cancel", false, ship.cx - 6, undefined, "end");
const ndr = box(X(3), y2, bw, bh, ["Delivery failed", "(NDR) → ANSWER", "with courier facts"], "answer", 1);
arrow(ofd.cx - 25, ofd.y + bh, ndr.cx - 25, y2 - 3, "fails", false, ofd.cx - 31, y2 - 40, "end");
arrow(ndr.cx + 30, y2 - 3, ofd.cx + 30, ofd.y + bh + 3, "reattempt", true, ofd.cx + 38, y2 - 40);
const nr = box(X(4), y2, bw, bh, ["“Not received”", "status mismatch", "→ ESCALATE"], "esc", 1);
arrow(dlv.cx, dlv.y + bh, nr.cx, y2 - 3, "");
const late = box(X(5), y2, bw, bh, ["Past 7 days", "ineligible (RP-02)", "→ ESCALATE"], "esc", 1);
arrow(win.cx, win.y + bh, late.cx, y2 - 3, "");
const ask = box(X(6), y2, bw, bh, ["Images / usage &lt; 1/3", "/ packing unknown", "→ ASK"], "ask", 1);
arrow(ret.cx, ret.y + bh, ask.cx, y2 - 3, "");
const out = box(X(7), y2, bw, bh, ["Store coupon (RP-05)", "never cash (RP-06)", "amount: CF-3 → omit"], "answer", 2);
arrow(rec.cx, rec.y + bh, rec.cx, y2 - 3, "");

// row 3 — RTO path
const y3 = 335;
const rto = box(X(3), y3, bw, bh, ["Attempts exhausted", "RTO initiated"], "neutral", 2);
arrow(ndr.cx, y2 + bh, rto.cx, y3 - 3, "");
const rtot = box(X(4), y3, bw, bh, ["RTO in transit", "back to warehouse"], "neutral", 1);
arrow(rto.x + bw, rto.cy, rtot.x - 3, rtot.cy, "");
const origin = box(X(5), y3, bw, bh, ["Back at origin"], "neutral", 1);
arrow(rtot.x + bw, rtot.cy, origin.x - 3, origin.cy, "");
const cod = box(X(6), y3, bw, bh, ["COD: nothing paid", "→ nothing to refund", "ANSWER (order data)"], "answer", 1);
const pre = box(X(7), y3, bw, bh, ["Prepaid: refund", "rule not in policy", "→ ESCALATE"], "esc", 1);
arrow(origin.x + bw, origin.cy - 8, cod.x - 3, cod.cy - 8, "");
parts.push(`<path d="M ${origin.x + bw} ${origin.cy + 14} C ${origin.x + bw + 60} ${y3 + bh + 40}, ${pre.x - 40} ${y3 + bh + 40}, ${pre.cx} ${pre.y + bh + 3}" fill="none" stroke="#4A5568" stroke-width="1.8" marker-end="url(#a)"/>`);
const cref = box(X(1), y3, bw, bh, ["Prepaid: refund to", "source, timeline in", "conflict (CF-2)"], "esc", 0);
arrow(canc.cx, y2 + bh, cref.cx, y3 - 3, "if refund timing asked", false, canc.cx + 6, y2 + bh + 32);
const codc = box(X(0), y3, bw, bh, ["COD cancel:", "nothing collected"], "answer", 0);
arrow(canc.x, canc.cy + 18, codc.cx, y3 - 3, "");

// note + legend
const yN = 440;
parts.push(`<rect x="20" y="${yN}" width="${W - 40}" height="54" rx="8" fill="#F7F8FB" stroke="#C9CED8"/>`);
parts.push(`<text x="36" y="${yN + 22}" font-size="14" fill="#1F2A44"><tspan font-weight="700">RTO ≠ customer return.</tspan> An RTO parcel never reached the customer: the courier sends it back after failed attempts.</text>`);
parts.push(`<text x="36" y="${yN + 42}" font-size="14" fill="#1F2A44">A customer return can start only after <tspan font-weight="700">Delivered</tspan>. The agent decides by order state, not by the word “return”.</text>`);
const yl = 512;
[["answer", "Answer (policy + order data)"], ["ask", "Ask (missing info)"], ["esc", "Escalate to human"], ["neutral", "Order state"]].forEach(([k, t], i) => {
  const x = 20 + i * 260;
  parts.push(`<rect x="${x}" y="${yl}" width="26" height="18" rx="4" fill="${C[k][0]}" stroke="${C[k][1]}" stroke-width="1.8"/>`);
  parts.push(`<text x="${x + 36}" y="${yl + 14}" font-size="13.5" fill="#1F2A44">${t}</text>`);
});
parts.push(`<text x="20" y="${yl + 48}" font-size="12.5" fill="#6B7280">Every draft → status “Pending human review”. Policy IDs: data/policy_snapshot/passages.json</text>`);

const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" font-family="Arial, Helvetica, sans-serif">
<defs><marker id="a" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0,0 L10,5 L0,10 z" fill="#4A5568"/></marker></defs>
${parts.join("\n")}
</svg>`;
fs.mkdirSync(OUT, { recursive: true });
fs.writeFileSync(path.join(OUT, "order_lifecycle.svg"), svg);
sharp(Buffer.from(svg), { density: 200 }).png().toFile(path.join(OUT, "order_lifecycle.png"))
  .then((i) => console.log("png", i.width, i.height));
