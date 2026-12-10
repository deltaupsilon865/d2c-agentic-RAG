# Failure → fix log

Fill this from **real** eval runs (`eval/results/*.json`); don't write hypothetical entries. The Loom should show at
least one entry end to end: the failing case, root cause, the change (prompt, model or retrieval), and the
regression numbers before and after (`validation/Golden_Dataset.xlsx` → Regression).

| ID | Date | Case | Version | Symptom | Root cause | Fix | Re-run result |
|---|---|---|---|---|---|---|---|
| F-01 | | | v1 | | | | |

## How to add a fix version
1. Copy `prompts/v1.ts` to `prompts/v2.ts` and make the change.
2. Register it in `prompts/index.ts` (`SETS = { v1: PROMPTS_V1, v2: PROMPTS_V2 }`).
3. `npm run eval -- --runs 1 --tag v2 --prompt v2`
4. `python tools/fill_results_xlsx.py --results eval/results/v2.json --baseline eval/results/v1-baseline.json --change "…"`
