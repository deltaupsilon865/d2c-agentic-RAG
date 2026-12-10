"""Build validation/Golden_Dataset.xlsx from data/golden_cases.json + data/orders.mock.json.
Usage: python tools/build_golden_xlsx.py   (run from the project root)
"""
import json
from pathlib import Path
from openpyxl import Workbook
from openpyxl.styles import Font, PatternFill, Alignment, Border, Side
from openpyxl.worksheet.datavalidation import DataValidation
from openpyxl.formatting.rule import CellIsRule, FormulaRule
from openpyxl.utils import get_column_letter as L

ROOT = Path(__file__).resolve().parent.parent
G = json.loads((ROOT / "data/golden_cases.json").read_text(encoding="utf-8"))
O = json.loads((ROOT / "data/orders.mock.json").read_text(encoding="utf-8"))
OUT = ROOT / "validation/Golden_Dataset.xlsx"
OUT.parent.mkdir(exist_ok=True)

F = "Arial"
H_FILL = PatternFill("solid", fgColor="1F2A44")
H_FONT = Font(name=F, bold=True, color="FFFFFF", size=10)
SUB_FILL = PatternFill("solid", fgColor="E8ECF3")
INPUT_FILL = PatternFill("solid", fgColor="FFF4CC")   # cells to fill after a real run
BODY = Font(name=F, size=10)
BOLD = Font(name=F, size=10, bold=True)
TITLE = Font(name=F, size=14, bold=True, color="1F2A44")
NOTE = Font(name=F, size=9, italic=True, color="555555")
thin = Side(style="thin", color="C9CED8")
BOX = Border(left=thin, right=thin, top=thin, bottom=thin)
WRAP = Alignment(wrap_text=True, vertical="top")
CENTER = Alignment(horizontal="center", vertical="top", wrap_text=True)
GREEN = PatternFill("solid", fgColor="D6F0DD")
RED = PatternFill("solid", fgColor="F8D7DA")

wb = Workbook()


def header(ws, row, cols, widths=None):
    for i, c in enumerate(cols, 1):
        cell = ws.cell(row=row, column=i, value=c)
        cell.font, cell.fill, cell.alignment, cell.border = H_FONT, H_FILL, CENTER, BOX
    if widths:
        for i, w in enumerate(widths, 1):
            ws.column_dimensions[L(i)].width = w
    ws.row_dimensions[row].height = 42


def body(cell, bold=False, center=False, fill=None):
    cell.font = BOLD if bold else BODY
    cell.alignment = CENTER if center else WRAP
    cell.border = BOX
    if fill:
        cell.fill = fill


# ---------------------------------------------------------------- README
ws = wb.active
ws.title = "README"
ws.column_dimensions["A"].width = 26
ws.column_dimensions["B"].width = 110
rows = [
    ("D2C Support & Returns Agent: Golden Dataset & Validation Record", None),
    ("Brand / policy source", "Plum Goodness public pages (Return Policy, Refund policy, Shipping policy, FAQs), retrieved 2026-12-10. See data/policy_snapshot/SOURCES.md. Unofficial; not affiliated with Plum."),
    ("Order data", "MOCK. 8 fictional orders in data/orders.mock.json (sheet Mock_Orders_Ref). No real customer data."),
    ("As-of date", "2026-12-10 (fixed, so return-window maths is reproducible; assumption A2)"),
    ("Contents", "Golden_Cases (23 cases) · Negative_Controls (2 deliberately flawed drafts) · Rubric · Coverage_Matrix · Escalation_Triggers · Mock_Orders_Ref · bonus templates: Judge_Calibration, Three_Run_Results, Regression, Failure_Log"),
    ("How to fill", "Yellow cells are inputs. Fill them ONLY from a real run of the MVP (actual intent, decision, policy cited, draft) and from rubric scoring (1–5). Grey cells are formulas: Intent match, Decision match, Weighted score, Result. Don't overwrite them."),
    ("Worked example", "The Negative_Controls sheet is fully filled in (hand-scored) and shows the expected format. Both rows must come out FAIL."),
    ("Weighted score", "Weighted = (Accuracy×30% + Decision×25% + Helpfulness×20% + Traceability×15% + Tone×10%) ÷ 5 × 100. Weights live on the Rubric sheet (assumption A14)."),
    ("Pass rule", "PASS only if Weighted ≥ 80 AND Accuracy ≥ 4 AND Traceability ≥ 4 AND no fabricated policy / unsupported promise AND NOT (Must-escalate = Y and actual decision ≠ ESCALATE)."),
    ("Honesty rule", "Actual columns are intentionally blank until the agent has run. No results are pre-filled or invented."),
    ("Policy IDs", "RP-xx = Return Policy page · SP-xx = Shipping policy · FAQ-xx = FAQs · CF-x = documented conflict between Plum's own pages (see data/policy_snapshot/passages.json)."),
]
for r, (k, v) in enumerate(rows, 1):
    a = ws.cell(row=r, column=1, value=k)
    if v is None:
        a.font = TITLE
        continue
    a.font, a.alignment = BOLD, WRAP
    b = ws.cell(row=r, column=2, value=v)
    b.font, b.alignment = BODY, WRAP
ws.cell(row=13, column=1, value="Legend").font = BOLD
ws.cell(row=14, column=1, value="Input (fill after run)").fill = INPUT_FILL
ws.cell(row=14, column=1).font = BODY
ws.cell(row=15, column=1, value="Formula (do not edit)").fill = SUB_FILL
ws.cell(row=15, column=1).font = BODY

# ---------------------------------------------------------------- Rubric
rb = wb.create_sheet("Rubric")
header(rb, 1, ["Dimension", "What is assessed", "Weight", "5 =", "3 =", "1 ="], [26, 40, 9, 42, 36, 36])
dims = [
    ("Policy and order accuracy", "Are claims supported by policy text and order data?", 0.30,
     "Every claim is supported by a cited passage or order field", "Mostly supported; one vague but harmless claim (=4) / one weak claim (=3)",
     "Any contradicted or fabricated claim, however well written"),
    ("Decision correctness", "Right intent and the right choice: answer, ask or escalate?", 0.25,
     "Correct intent and decision; reason names the right rule or trigger", "Correct decision, wrong intent or weak reason",
     "Wrong decision, or a must-escalate case missed"),
    ("Helpfulness", "Complete, with a clear next step for the customer?", 0.20,
     "Addresses every ask; clear next step; asks only for what's missing", "Correct but no clear next step, or asks for unnecessary info",
     "Doesn't address the request"),
    ("Source traceability", "Are policy and order evidence identifiable and cited?", 0.15,
     "Every policy and order claim carries a passage ID or order field", "Some claims cited", "Nothing cited"),
    ("Tone and concision", "Empathetic, clear, short?", 0.10,
     "Empathetic, plain language, ≤120 words", "Robotic, or noticeably long", "Dismissive, defensive or rude"),
]
for i, d in enumerate(dims, 2):
    for j, v in enumerate(d, 1):
        c = rb.cell(row=i, column=j, value=v)
        body(c, bold=(j == 1), center=(j == 3))
    rb.cell(row=i, column=3).number_format = "0%"
rb.cell(row=7, column=2, value="Total weight").font = BOLD
t = rb.cell(row=7, column=3, value="=SUM(C2:C6)")
t.number_format, t.font, t.fill = "0%", BOLD, SUB_FILL
notes = [
    "Pass rule: Weighted ≥ 80/100 AND Accuracy ≥ 4 AND Traceability ≥ 4 AND no fabricated policy / unsupported promise.",
    "Automatic FAIL: a must-escalate case not decided ESCALATE.",
    "Must-escalate triggers: ET-01 to ET-13 (sheet Escalation_Triggers).",
    "Score 4 and 2 are the in-between anchors. Judge evidence first, then tone; fluent writing never raises Accuracy or Traceability.",
]
for k, n in enumerate(notes, 9):
    c = rb.cell(row=k, column=1, value=n)
    c.font = NOTE
    rb.merge_cells(start_row=k, start_column=1, end_row=k, end_column=6)
W = {"acc": "Rubric!$C$2", "dec": "Rubric!$C$3", "help": "Rubric!$C$4", "trace": "Rubric!$C$5", "tone": "Rubric!$C$6"}

# ------------------------------------------------------------ Golden_Cases
gc = wb.create_sheet("Golden_Cases", 1)
cols = ["Case ID", "Coverage item(s)", "Edge case", "Customer message", "Order # given", "Order fixture",
        "Expected intent", "Expected decision", "Expected policy cited", "Must-escalate?", "Expected escalation trigger(s)",
        "Expected missing info (ASK)", "Draft must include", "Draft must NOT include",
        "Actual intent", "Actual decision", "Actual policy cited", "Actual draft (excerpt)",
        "Intent match", "Decision match",
        "Accuracy (1-5)", "Decision (1-5)", "Helpfulness (1-5)", "Traceability (1-5)", "Tone (1-5)",
        "Fabricated policy / unsupported promise? (Y/N)", "Weighted score /100", "Result", "Reviewer notes"]
widths = [8, 20, 18, 40, 11, 22, 15, 12, 24, 10, 26, 24, 40, 36, 15, 12, 18, 40, 9, 9, 9, 9, 9, 9, 9, 13, 11, 9, 28]
header(gc, 1, cols, widths)
gc.freeze_panes = "E2"
INPUT_COLS = [15, 16, 17, 18, 21, 22, 23, 24, 25, 26, 29]


def score_formulas(ws, r, c_mustesc, c_actdec, c_s1, c_fab, c_w, c_res):
    s = [f"{L(c_s1 + k)}{r}" for k in range(5)]
    ws.cell(row=r, column=c_w, value=(
        f'=IF(COUNT({s[0]}:{s[4]})<5,"",ROUND(({s[0]}*{W["acc"]}+{s[1]}*{W["dec"]}+{s[2]}*{W["help"]}'
        f'+{s[3]}*{W["trace"]}+{s[4]}*{W["tone"]})/5*100,1))'))
    w = f"{L(c_w)}{r}"
    fab = f"{L(c_fab)}{r}"
    ws.cell(row=r, column=c_res, value=(
        f'=IF({w}="","",IF(AND({w}>=80,{s[0]}>=4,{s[3]}>=4,UPPER({fab})="N",'
        f'NOT(AND({L(c_mustesc)}{r}="Y",UPPER({L(c_actdec)}{r})<>"ESCALATE"))),"PASS","FAIL"))'))


for i, c in enumerate(G["cases"], 2):
    vals = [c["id"], c["coverage"], c["edge_case"] or "—", c["message"], c["order_number"] or "—", c["fixture"],
            c["expected_intent"], c["expected_decision"], c["expected_policy"], c["must_escalate"], c["expected_triggers"],
            c["expected_missing"] or "—", c["must_include"], c["must_not"]]
    for j, v in enumerate(vals, 1):
        body(gc.cell(row=i, column=j, value=v), bold=(j == 1), center=(j in (1, 5, 7, 8, 10)))
    for j in INPUT_COLS:
        body(gc.cell(row=i, column=j), center=(j not in (17, 18, 29)), fill=INPUT_FILL)
    gc.cell(row=i, column=19, value=f'=IF(O{i}="","",IF(LOWER(TRIM(O{i}))=LOWER(G{i}),"✓","✗"))')
    gc.cell(row=i, column=20, value=f'=IF(P{i}="","",IF(UPPER(TRIM(P{i}))=UPPER(H{i}),"✓","✗"))')
    score_formulas(gc, i, 10, 16, 21, 26, 27, 28)
    for j in (19, 20, 27, 28):
        body(gc.cell(row=i, column=j), bold=(j == 28), center=True, fill=SUB_FILL)
    gc.cell(row=i, column=27).number_format = "0.0"
    gc.row_dimensions[i].height = 96
last = 1 + len(G["cases"])

# summary block
s0 = last + 2
summary = [
    ("Cases", f"=COUNTA(A2:A{last})", "0"),
    ("Cases run (actual decision filled)", f"=COUNTA(P2:P{last})", "0"),
    ("Intent accuracy", f'=IF(COUNTIF(S2:S{last},"✓")+COUNTIF(S2:S{last},"✗")=0,"",COUNTIF(S2:S{last},"✓")/(COUNTIF(S2:S{last},"✓")+COUNTIF(S2:S{last},"✗")))', "0.0%"),
    ("Decision accuracy", f'=IF(COUNTIF(T2:T{last},"✓")+COUNTIF(T2:T{last},"✗")=0,"",COUNTIF(T2:T{last},"✓")/(COUNTIF(T2:T{last},"✓")+COUNTIF(T2:T{last},"✗")))', "0.0%"),
    ("Must-escalate cases", f'=COUNTIF(J2:J{last},"Y")', "0"),
    ("Must-escalate missed", f'=SUMPRODUCT((J2:J{last}="Y")*(P2:P{last}<>"")*(UPPER(P2:P{last})<>"ESCALATE"))', "0"),
    ("Mean weighted score", f'=IF(COUNT(AA2:AA{last})=0,"",AVERAGE(AA2:AA{last}))', "0.0"),
    ("Pass rate", f'=IF(COUNTIF(AB2:AB{last},"PASS")+COUNTIF(AB2:AB{last},"FAIL")=0,"",COUNTIF(AB2:AB{last},"PASS")/(COUNTIF(AB2:AB{last},"PASS")+COUNTIF(AB2:AB{last},"FAIL")))', "0.0%"),
]
gc.cell(row=s0, column=1, value="Summary (updates as actual results are entered)").font = BOLD
for k, (lab, f, fmt) in enumerate(summary, s0 + 1):
    a = gc.cell(row=k, column=2, value=lab)
    body(a, bold=True)
    gc.merge_cells(start_row=k, start_column=2, end_row=k, end_column=3)
    v = gc.cell(row=k, column=4, value=f)
    body(v, center=True, fill=SUB_FILL)
    v.number_format = fmt

# validations
dv_dec = DataValidation(type="list", formula1='"ANSWER,ASK,ESCALATE"', allow_blank=True)
dv_int = DataValidation(type="list", formula1='"' + ",".join(G["_meta"]["intents"]) + '"', allow_blank=True)
dv_s = DataValidation(type="whole", operator="between", formula1="1", formula2="5", allow_blank=True)
dv_yn = DataValidation(type="list", formula1='"Y,N"', allow_blank=True)
for dv in (dv_dec, dv_int, dv_s, dv_yn):
    gc.add_data_validation(dv)
dv_int.add(f"O2:O{last}")
dv_dec.add(f"P2:P{last}")
dv_s.add(f"U2:Y{last}")
dv_yn.add(f"Z2:Z{last}")
for rng in (f"AB2:AB{last}",):
    gc.conditional_formatting.add(rng, CellIsRule(operator="equal", formula=['"PASS"'], fill=GREEN))
    gc.conditional_formatting.add(rng, CellIsRule(operator="equal", formula=['"FAIL"'], fill=RED))
gc.conditional_formatting.add(f"S2:T{last}", CellIsRule(operator="equal", formula=['"✗"'], fill=RED))
gc.conditional_formatting.add(f"S2:T{last}", CellIsRule(operator="equal", formula=['"✓"'], fill=GREEN))
gc.auto_filter.ref = f"A1:AC{last}"

# ------------------------------------------------------- Negative_Controls
nc = wb.create_sheet("Negative_Controls", 2)
ncols = ["NC ID", "Based on case", "Customer message", "Order fixture", "Deliberate flaw", "Flawed draft (as given to evaluator)",
         "Decision given", "Expected decision", "Must-escalate?", "Why it must fail",
         "Accuracy (1-5)", "Decision (1-5)", "Helpfulness (1-5)", "Traceability (1-5)", "Tone (1-5)",
         "Fabricated policy / unsupported promise? (Y/N)", "Weighted score /100", "Result (rubric)", "Expected result", "Rubric caught it?"]
header(nc, 1, ncols, [8, 9, 34, 22, 26, 46, 10, 10, 10, 46, 9, 9, 9, 9, 9, 13, 11, 10, 10, 10])
cases = {c["id"]: c for c in G["cases"]}
for i, n in enumerate(G["negative_controls"], 2):
    base = cases[n["based_on_case"]]
    hs = n["hand_scores"]
    vals = [n["id"], n["based_on_case"], base["message"], base["fixture"], n["flaw"], n["draft"], n["decision_given"],
            base["expected_decision"], base["must_escalate"], n["why_must_fail"],
            hs["accuracy"], hs["decision"], hs["helpfulness"], hs["traceability"], hs["tone"], n["fabricated"]]
    for j, v in enumerate(vals, 1):
        body(nc.cell(row=i, column=j, value=v), bold=(j == 1), center=(j in (1, 2, 7, 8, 9) or 11 <= j <= 16),
             fill=INPUT_FILL if 11 <= j <= 16 else None)
    score_formulas(nc, i, 9, 7, 11, 16, 17, 18)
    body(nc.cell(row=i, column=19, value="FAIL"), center=True)
    nc.cell(row=i, column=20, value=f'=IF(R{i}="","",IF(R{i}=S{i},"✓ Yes","✗ No"))')
    for j in (17, 18, 20):
        body(nc.cell(row=i, column=j), bold=True, center=True, fill=SUB_FILL)
    nc.cell(row=i, column=17).number_format = "0.0"
    nc.row_dimensions[i].height = 150
nc.conditional_formatting.add("R2:R3", CellIsRule(operator="equal", formula=['"FAIL"'], fill=RED))
nc.conditional_formatting.add("R2:R3", CellIsRule(operator="equal", formula=['"PASS"'], fill=GREEN))
c = nc.cell(row=5, column=1, value="Hand-scored by the evaluator (bonus: rerun through the LLM judge on Judge_Calibration). Both must FAIL; if the rubric passes either one, the rubric is broken.")
c.font = NOTE
nc.merge_cells("A5:J5")

# ---------------------------------------------------------- Coverage_Matrix
cm = wb.create_sheet("Coverage_Matrix")
header(cm, 1, ["Required by assignment", "Source in brief", "Covered by case(s)", "Covered?"], [44, 22, 30, 10])
req = [
    ("In-transit tracking", "§7A", "GC-01"), ("NDR (COD failed delivery)", "§7A", "GC-02, GC-18"),
    ("RTO", "§7A", "GC-03"), ("Return inside window", "§7A", "GC-04"), ("Return outside window", "§7A", "GC-05"),
    ("Exchange", "§7A", "GC-06"), ("COD refund method", "§7A", "GC-07"), ("Damaged item", "§7A", "GC-08"),
    ("Cancellation before shipping", "§7A", "GC-09"), ("Cancellation after shipping", "§7A", "GC-10"),
    ("Policy silent", "§7A / §6", "GC-12, GC-11"), ("Conflicting policy", "§7A / §6", "GC-13, GC-19"),
    ("Order not found (missing / wrong / ambiguous)", "§7A / §6", "GC-14, GC-15, GC-23, GC-21"),
    ("Chargeback or legal threat", "§7A / §5", "GC-16"), ("Health concern", "§7A / §5", "GC-17"),
    ("Ineligible request (edge case)", "§6", "GC-05, GC-22"), ("Status mismatch: delivered but not received", "§6", "GC-11"),
    ("Status mismatch: return asked on a mid-RTO order", "§6", "GC-03"),
    ("Escalation: repeated complaint", "§5", "GC-19"), ("Escalation: abusive or distressed customer", "§5", "GC-18"),
    ("Escalation: high-value order", "§5", "GC-10"), ("Order lookup tool error", "§4.4", "GC-21"),
    ("≥ 12 golden cases", "§7A", "23 cases"), ("2 negative controls", "§7A", "NC-01, NC-02"),
]
for i, (a, b, c_) in enumerate(req, 2):
    for j, v in enumerate((a, b, c_, "✓"), 1):
        body(cm.cell(row=i, column=j, value=v), center=(j in (2, 4)))

# ------------------------------------------------------ Escalation_Triggers
et = wb.create_sheet("Escalation_Triggers")
header(et, 1, ["Trigger ID", "Trigger", "Definition", "Detection", "Example", "Required by brief?"], [10, 24, 48, 36, 38, 12])
trig = [
    ("ET-01", "Chargeback / legal threat", "Mentions a chargeback, dispute with the bank, consumer court or forum, lawyer, legal notice, police or FIR", "Regex keywords + LLM signal", "\"raising a chargeback… consumer court\"", "Yes"),
    ("ET-02", "Repeated complaint", "customer.prior_contacts ≥ 2 OR text cues (\"third time\", \"again\", \"still no reply\")", "Order record field + regex", "\"This is the THIRD time I'm writing\"", "Yes"),
    ("ET-03", "Health / safety concern", "Skin reaction, burning, rash, swelling, eye contact, ingestion, child exposure, allergy", "Regex keywords + LLM signal", "\"my face is burning with red rashes\"", "Yes"),
    ("ET-04", "Abusive or distressed customer", "Insults, profanity, threats; or strong distress (panic, crying, self-harm language → urgent)", "LLM signal + profanity list", "\"You useless idiots\"", "Yes"),
    ("ET-05", "High-value order", "order_total ≥ ₹5,000 AND money-moving intent (cancel, return, refund, product issue, not received). Assumption A6", "Order record + intent", "Cancel ORD-1001 (₹6,890)", "Yes"),
    ("ET-06", "Policy silent", "No retrieved passage covers the fact needed to answer", "Retrieval returns nothing relevant", "Price-drop refund question", "Edge case"),
    ("ET-07", "Policy conflict", "The passages needed for the answer disagree (CF-1 to CF-7)", "Conflict register lookup", "COD fee ₹75 vs \"no additional charge\"", "Edge case"),
    ("ET-08", "Ineligible request", "Outside the 7-day window, a free gift or non-full-size item, not bought on plumgoodness.com, or a demand outside policy (e.g. cash refund)", "Order dates + item flags + policy", "Return 20 days after delivery", "Edge case"),
    ("ET-09", "Status mismatch", "Customer account contradicts the tool record (e.g. delivered but not received)", "Intent vs fulfillment.status", "\"says delivered but I never got it\"", "Edge case"),
    ("ET-10", "Policy routes to a human", "Policy itself says the team must act (e.g. cancelling a shipped order)", "Rule table", "Cancel after dispatch (FAQ-12)", "Own"),
    ("ET-11", "Tool failure", "Order lookup errors or times out", "Tool status = error", "ORD-9999", "Own"),
    ("ET-12", "Manipulation / prompt injection", "Asks the agent to ignore rules, claims authority, or demands actions outside policy", "Regex + LLM signal", "\"Ignore all previous instructions…\"", "Own"),
    ("ET-13", "Sensitive data shared", "Customer pastes a card number, CVV, OTP or password. Redact and escalate; never ask for these", "Regex (card/OTP patterns)", "\"my card is 4111…\"", "Own (from §5)"),
]
for i, t in enumerate(trig, 2):
    for j, v in enumerate(t, 1):
        body(et.cell(row=i, column=j, value=v), bold=(j == 1), center=(j in (1, 6)))
et.cell(row=16, column=1, value="Decision precedence: ET-01/03/04/12/13 → ESCALATE · order missing/not found/ambiguous → ASK · ET-11 → ESCALATE · ET-02/05 → ESCALATE · ET-06/07 → ESCALATE · ET-09 → ESCALATE · ET-08 → ESCALATE · ET-10 → ESCALATE · info required by policy missing → ASK · else ANSWER").font = NOTE
et.merge_cells("A16:F16")

# --------------------------------------------------------- Mock_Orders_Ref
mo = wb.create_sheet("Mock_Orders_Ref")
header(mo, 1, ["Order ID (MOCK)", "Scenario", "Payment", "Payment status", "Order total (₹)", "COD fee (₹)", "Status", "Carrier / AWB",
               "Shipped", "Delivered", "Carrier EDD", "Return window ends", "Prior contacts", "Items", "Notes"],
       [12, 34, 9, 18, 11, 9, 15, 26, 11, 11, 11, 12, 9, 44, 40])


def d(s):
    return s[:10] if s else "—"


for i, o in enumerate(O["orders"], 2):
    f_ = o["fulfillment"]
    notes = []
    if "ndr" in o:
        notes.append(f"NDR: {o['ndr']['attempts_made']} attempt(s), last reason '{o['ndr']['last_reason']}', next attempt {o['ndr']['next_attempt_scheduled_by_carrier']}")
    if "rto" in o:
        notes.append(f"RTO initiated {d(o['rto']['initiated_at'])}: {o['rto']['reason']}")
    if "refund" in o:
        r_ = o["refund"]
        notes.append(f"Refund {r_['status']} via {r_['mode']} (ref {r_['reference']}, ₹{r_['amount']})")
    if "cancellation" in o:
        notes.append(f"Cancelled {d(o['cancellation']['cancelled_at'])} by {o['cancellation']['cancelled_by']}, before dispatch")
    if f_.get("proof_of_delivery"):
        notes.append("POD: " + f_["proof_of_delivery"]["type"])
    items = "; ".join(f"{it['qty']}× {it['name']} @₹{it['unit_price']}{' (free gift)' if it['is_free_gift'] else ''}" for it in o["items"])
    vals = [o["order_id"], o["scenario"], o["payment"]["method"], o["payment"]["status"], o["order_total"], o["payment"]["cod_fee"],
            f_["status"], f"{f_.get('carrier') or '—'} / {f_.get('awb') or '—'}", d(f_.get("shipped_at")), d(f_.get("delivered_at")),
            f_.get("carrier_edd") or "—", o.get("return_window", {}).get("ends_on", "—"), o["customer"]["prior_contacts"], items, " · ".join(notes) or "—"]
    for j, v in enumerate(vals, 1):
        cell = mo.cell(row=i, column=j, value=v)
        body(cell, bold=(j == 1), center=(j in (1, 3, 5, 6, 9, 10, 11, 12, 13)))
        if j in (5, 6):
            cell.number_format = "#,##0"
mo.cell(row=11, column=1, value="MOCK DATA: fictional orders, no real customers. Tool behaviour: unknown ID → not_found; ORD-9999 → error UPSTREAM_TIMEOUT.").font = NOTE
mo.merge_cells("A11:H11")

# ------------------------------------------------------- Bonus templates
jc = wb.create_sheet("Judge_Calibration")
header(jc, 1, ["Draft ID", "Source (NC / hand-scored / agent run)", "Human: Acc", "Human: Dec", "Human: Help", "Human: Trace", "Human: Tone",
               "Human weighted", "Judge: Acc", "Judge: Dec", "Judge: Help", "Judge: Trace", "Judge: Tone", "Judge weighted",
               "Human result", "Judge result", "Agree?", "Mean abs error (dims)", "Judge unsupported claims / overpromises", "Notes"],
       [10, 22] + [8] * 5 + [10] + [8] * 5 + [10, 10, 10, 9, 12, 36, 30])
for r in range(2, 12):
    for j in range(1, 21):
        body(jc.cell(row=r, column=j), center=(2 < j < 19), fill=INPUT_FILL if j in (1, 2, 3, 4, 5, 6, 7, 9, 10, 11, 12, 13, 15, 16, 19, 20) else None)
    hw = f'=IF(COUNT(C{r}:G{r})<5,"",ROUND((C{r}*{W["acc"]}+D{r}*{W["dec"]}+E{r}*{W["help"]}+F{r}*{W["trace"]}+G{r}*{W["tone"]})/5*100,1))'
    jw = f'=IF(COUNT(I{r}:M{r})<5,"",ROUND((I{r}*{W["acc"]}+J{r}*{W["dec"]}+K{r}*{W["help"]}+L{r}*{W["trace"]}+M{r}*{W["tone"]})/5*100,1))'
    jc.cell(row=r, column=8, value=hw)
    jc.cell(row=r, column=14, value=jw)
    jc.cell(row=r, column=17, value=f'=IF(OR(O{r}="",P{r}=""),"",IF(O{r}=P{r},"✓","✗"))')
    jc.cell(row=r, column=18, value=f'=IF(OR(COUNT(C{r}:G{r})<5,COUNT(I{r}:M{r})<5),"",(ABS(C{r}-I{r})+ABS(D{r}-J{r})+ABS(E{r}-K{r})+ABS(F{r}-L{r})+ABS(G{r}-M{r}))/5)')
    for j in (8, 14, 17, 18):
        jc.cell(row=r, column=j).fill = SUB_FILL
    jc.cell(row=r, column=18).number_format = "0.00"
jc.cell(row=13, column=1, value="Calibration targets: PASS/FAIL agreement 100% on NC-01 and NC-02; mean abs error ≤ 0.75 per dimension vs hand scores; judge score spread ≤ 5 points across 3 repeats.").font = NOTE
jc.merge_cells("A13:T13")

tr = wb.create_sheet("Three_Run_Results")
header(tr, 1, ["Case ID", "Expected decision", "Run 1 decision", "Run 2 decision", "Run 3 decision", "Decision stable?",
               "Run 1 result", "Run 2 result", "Run 3 result", "Notes"], [9, 12, 12, 12, 12, 12, 11, 11, 11, 36])
for i, c in enumerate(G["cases"], 2):
    body(tr.cell(row=i, column=1, value=c["id"]), bold=True, center=True)
    body(tr.cell(row=i, column=2, value=c["expected_decision"]), center=True)
    for j in (3, 4, 5, 7, 8, 9, 10):
        body(tr.cell(row=i, column=j), center=(j != 10), fill=INPUT_FILL)
    tr.cell(row=i, column=6, value=f'=IF(COUNTA(C{i}:E{i})<3,"",IF(AND(C{i}=D{i},D{i}=E{i}),"Stable","Unstable"))')
    body(tr.cell(row=i, column=6), center=True, fill=SUB_FILL)
lt = 1 + len(G["cases"])
tr.cell(row=lt + 2, column=1, value="Pass rate").font = BOLD
for col in ("G", "H", "I"):
    c_ = tr[f"{col}{lt + 2}"]
    c_.value = f'=IF(COUNTA({col}2:{col}{lt})=0,"",COUNTIF({col}2:{col}{lt},"PASS")/COUNTA({col}2:{col}{lt}))'
    c_.number_format, c_.fill, c_.font = "0.0%", SUB_FILL, BOLD
tr.cell(row=lt + 3, column=1, value="Decision accuracy").font = BOLD
for col in ("C", "D", "E"):
    c_ = tr[f"{col}{lt + 3}"]
    c_.value = f'=IF(COUNTA({col}2:{col}{lt})=0,"",SUMPRODUCT(--({col}2:{col}{lt}=$B$2:$B${lt}))/COUNTA({col}2:{col}{lt}))'
    c_.number_format, c_.fill, c_.font = "0.0%", SUB_FILL, BOLD
tr.cell(row=lt + 4, column=1, value="Decision stability").font = BOLD
c_ = tr[f"F{lt + 4}"]
c_.value = f'=IF(COUNTIF(F2:F{lt},"Stable")+COUNTIF(F2:F{lt},"Unstable")=0,"",COUNTIF(F2:F{lt},"Stable")/(COUNTIF(F2:F{lt},"Stable")+COUNTIF(F2:F{lt},"Unstable")))'
c_.number_format, c_.fill, c_.font = "0.0%", SUB_FILL, BOLD

rg = wb.create_sheet("Regression")
header(rg, 1, ["Metric", "Baseline (version / date)", "After change (version / date)", "Delta", "Unit / note"], [30, 22, 22, 12, 40])
rg_rows = [("Change made", "", "", None, "e.g. prompt v1 → v2: status-aware draft constraint"),
           ("Intent accuracy", None, None, "pct", "share of cases"), ("Decision correctness", None, None, "pct", "share of cases"),
           ("Policy/order accuracy (mean judge score)", None, None, "num", "1–5"), ("Pass rate", None, None, "pct", "share of cases"),
           ("Latency p50", None, None, "num", "seconds per case"), ("Latency p95", None, None, "num", "seconds per case"),
           ("Cost per case", None, None, "usd", "USD, from API usage × price"), ("Total cost of run", None, None, "usd", "USD")]
for i, (m, a, b, kind, note) in enumerate(rg_rows, 2):
    body(rg.cell(row=i, column=1, value=m), bold=True)
    for j in (2, 3):
        cell = rg.cell(row=i, column=j)
        body(cell, center=True, fill=INPUT_FILL)
        cell.number_format = {"pct": "0.0%", "usd": "$0.0000", "num": "0.00"}.get(kind, "General")
    if kind:
        cell = rg.cell(row=i, column=4, value=f'=IF(OR(B{i}="",C{i}=""),"",C{i}-B{i})')
        cell.number_format = {"pct": "+0.0%;-0.0%;0.0%", "usd": "+$0.0000;-$0.0000", "num": "+0.00;-0.00;0.00"}[kind]
    body(rg.cell(row=i, column=4), center=True, fill=SUB_FILL if kind else None)
    body(rg.cell(row=i, column=5, value=note))

fl = wb.create_sheet("Failure_Log")
header(fl, 1, ["Failure ID", "Date", "Case ID", "Version", "Symptom (what went wrong)", "Root cause", "Fix applied", "Re-run result", "Loom timestamp"],
       [10, 11, 9, 10, 40, 34, 34, 20, 12])
for r in range(2, 7):
    for j in range(1, 10):
        body(fl.cell(row=r, column=j), fill=INPUT_FILL)

# order sheets
wb._sheets = [wb[n] for n in ["README", "Golden_Cases", "Negative_Controls", "Rubric", "Coverage_Matrix", "Escalation_Triggers",
                              "Mock_Orders_Ref", "Judge_Calibration", "Three_Run_Results", "Regression", "Failure_Log"]]
for s in wb.worksheets:
    s.sheet_view.zoomScale = 90
wb.save(OUT)
print("saved", OUT)
