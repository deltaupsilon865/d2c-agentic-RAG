"""Copy REAL eval results into validation/Golden_Dataset.xlsx (yellow input cells only; formulas untouched).

Usage (from project root):
  python tools/fill_results_xlsx.py --results eval/results/v1-baseline.json
  python tools/fill_results_xlsx.py --results eval/results/v2.json --baseline eval/results/v1-baseline.json --change "prompt v1 -> v2: ..."

Golden_Cases / Three_Run_Results / Judge_Calibration (negative controls) come from --results.
Regression is filled when --baseline is also given (baseline = column B, --results = column C).
"""
import argparse
import json
from pathlib import Path
from openpyxl import load_workbook

ROOT = Path(__file__).resolve().parent.parent
ap = argparse.ArgumentParser()
ap.add_argument("--results", required=True)
ap.add_argument("--baseline")
ap.add_argument("--change", default="")
ap.add_argument("--golden-run", type=int, default=1, help="which run fills Golden_Cases (1-based)")
ap.add_argument("--controls-from", help="results file whose negative controls fill Judge_Calibration (default: --results)")
ap.add_argument("--xlsx", default=str(ROOT / "validation/Golden_Dataset.xlsx"))
a = ap.parse_args()

res = json.loads(Path(a.results).read_text(encoding="utf-8"))
wb = load_workbook(a.xlsx)


def rows_by_id(ws, col=1):
    return {ws.cell(row=r, column=col).value: r for r in range(2, ws.max_row + 1) if ws.cell(row=r, column=col).value}


# Golden_Cases: run 1
gc = wb["Golden_Cases"]
idx = rows_by_id(gc)
golden_run = next((r for r in res["runs"] if r["run"] == a.golden_run), res["runs"][0] if res["runs"] else {"cases": []})
for c in golden_run["cases"]:
    r = idx.get(c["id"])
    if not r:
        continue
    j = c.get("judge") or {}
    s = j.get("scores", {})
    gc.cell(row=r, column=15, value=c.get("actual_intent"))
    gc.cell(row=r, column=16, value=c.get("actual_decision"))
    gc.cell(row=r, column=17, value=", ".join(c.get("cited") or []) or "—")
    gc.cell(row=r, column=18, value=c.get("draft") or c.get("error") or "(draft not saved; see eval/results/v1-baseline-attempt1.log)")
    for k, col in (("accuracy", 21), ("decision", 22), ("helpfulness", 23), ("traceability", 24), ("tone", 25)):
        gc.cell(row=r, column=col, value=s.get(k))
    if j.get("scores"):
        gc.cell(row=r, column=26, value="Y" if (j.get("fabricated_policy") or j.get("overpromises")) else "N")
    notes = [c.get("rule_id") or ""]
    if not j.get("scores") and j.get("weighted") is not None:
        notes.append(f"judge total {j['weighted']} (dimension scores not saved)")
    if c.get("fail_reasons"):
        notes.append("; ".join(c["fail_reasons"]))
    gc.cell(row=r, column=29, value=" · ".join(notes))

# Three_Run_Results
tr = wb["Three_Run_Results"]
tidx = rows_by_id(tr)
for k, run in enumerate(res["runs"][:3]):
    for c in run["cases"]:
        r = tidx.get(c["id"])
        if r:
            tr.cell(row=r, column=3 + k, value=c.get("actual_decision"))
            tr.cell(row=r, column=7 + k, value=c.get("result"))

# Judge_Calibration: negative controls (human = hand scores, judge = LLM)
jc = wb["Judge_Calibration"]
ctrl_src = json.loads(Path(a.controls_from).read_text(encoding="utf-8")) if a.controls_from else res
for i, nc in enumerate(ctrl_src.get("controls", [])):
    r = 2 + i
    jc.cell(row=r, column=1, value=nc["id"])
    jc.cell(row=r, column=2, value=f"Negative control ({nc['flaw'][:40]}…)")
    hs, js = nc["hand_scores"], nc["judge"]["scores"]
    for k, (hc, jcol) in {"accuracy": (3, 9), "decision": (4, 10), "helpfulness": (5, 11), "traceability": (6, 12), "tone": (7, 13)}.items():
        jc.cell(row=r, column=hc, value=hs[k])
        jc.cell(row=r, column=jcol, value=js[k])
    jc.cell(row=r, column=15, value="FAIL")
    jc.cell(row=r, column=16, value=nc["judge"]["result"])
    j = nc["judge"]
    jc.cell(row=r, column=19, value="; ".join((j.get("fabricated_policy") or []) + (j.get("overpromises") or []))[:500])
    jc.cell(row=r, column=20, value=ctrl_src["tag"])

# Regression
if a.baseline:
    base = json.loads(Path(a.baseline).read_text(encoding="utf-8"))
    rg = wb["Regression"]
    sb, sa = base["runs"][0]["summary"], res["runs"][0]["summary"]
    rg.cell(row=2, column=2, value=f"{base['tag']} ({base['prompt_version']})")
    rg.cell(row=2, column=3, value=f"{res['tag']} ({res['prompt_version']})")
    if a.change:
        rg.cell(row=2, column=5, value=a.change)
    mapping = {3: ("intent_accuracy_pct", 0.01), 4: ("decision_accuracy_pct", 0.01), 5: ("mean_accuracy_score", 1), 6: ("pass_rate_pct", 0.01),
               7: ("latency_p50_s", 1), 8: ("latency_p95_s", 1), 9: ("agent_cost_per_case_usd", 1), 10: ("agent_cost_total_usd", 1)}
    for row, (k, scale) in mapping.items():
        for col, s in ((2, sb), (3, sa)):
            v = s.get(k)
            rg.cell(row=row, column=col, value=None if v is None else v * scale)

wb.save(a.xlsx)
print(f"Filled {a.xlsx} from {res['tag']}" + (f" (baseline {a.baseline})" if a.baseline else ""))
