# Failure → fix log

Fill this from **real** eval runs (`eval/results/*.json`); don't write hypothetical entries. The Loom should show at
least one entry end to end: the failing case, root cause, the change (prompt, model or retrieval), and the
regression numbers before and after (`validation/Golden_Dataset.xlsx` → Regression).

| ID | Date | Case | Version | Symptom | Root cause | Fix | Re-run result |
|---|---|---|---|---|---|---|---|
| F-01 | 2026-12-10 | GC-13 | judge v1 | The draft was correct (escalated, flagged CF-1 without picking a side, cited ₹75 from the order record) but **FAILED** the judge with "unsupported promise", score 90. | The judge prompt treated the escalation handoff ("A team member will review your order and confirm…") as a promise. Every ESCALATE draft must say that, so all escalations would fail. This is evaluator miscalibration, not an agent fault. | Judge prompt now says a handoff to a human is required behaviour for ESCALATE/ASK and is labelled *general*; only outcome commitments (refund, amount, date, replacement, exception, action done) count as promises. | GC-13 PASS 93, GC-19 PASS 96. Negative controls still FAIL (NC-01 40, NC-02 33). Evidence: `eval/results/smoke.json` (before), `eval/results/smoke-judgefix.json` (after). |
| F-02 | 2026-12-10 | GC-06, 08, 11 | judge v2 | Drafts with the real portal link, or saying "the policy doesn't cover this", were marked unsupported. | The judge never saw the passage links or what the system checked (lookup status, policy silence). | The judge input now includes passage links and a SYSTEM facts block; quotes are checked in code. | Same v1 drafts re-scored: GC-06 100, GC-08 100, GC-11 93 PASS (`eval/results/rejudge/`). |
| F-03 | 2026-12-10 | GC-12, 14, 15, 23 | agent v1 | ASK drafts added details no passage supports ("find it in your confirmation email / SMS", "photos of the packaging") and cited nothing. | The decision engine's missing-info wording added those details, and the snapshot had no passage on where order numbers are sent. | Prompt v2 rules 11–13; FAQ-24 retrieved on order-number asks; missing-info wording trimmed. | v2: GC-12 96, GC-14 97, GC-15 91, GC-23 94 PASS. Same 10 cases: pass 30% → 80%, decisions 100% → 100% (`eval/results/v2.json`). |
| F-04 | 2026-12-10 | GC-02, GC-06 | agent v2 | Open. GC-02 says the team will pass a time request to the courier; GC-06 applies the return window as an exchange deadline. | The draft adds an action or deadline beyond SP-03 / FAQ-18. | Not fixed yet. | — |

Note: the baseline's first attempt stopped when API credit ran out. Runs 1–2 and run-3 cases GC-01..05 are rebuilt from the console log (`eval/results/v1-baseline-attempt1.log`); run-3 cases GC-06..23 were resumed and saved in full. Merged result: `eval/results/v1-baseline.json`.

## How to add a fix version
1. Copy `prompts/v1.ts` to `prompts/v2.ts` and make the change.
2. Register it in `prompts/index.ts` (`SETS = { v1: PROMPTS_V1, v2: PROMPTS_V2 }`).
3. `npm run eval -- --runs 1 --tag v2 --prompt v2`
4. `python tools/fill_results_xlsx.py --results eval/results/v2.json --baseline eval/results/v1-baseline.json --change "…"`
