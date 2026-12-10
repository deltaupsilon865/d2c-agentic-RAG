# D2C Support & Returns Agent (MVP)

An agent that takes **one customer message** (and an optional order number) and returns **one decision**
(`ANSWER` / `ASK` / `ESCALATE`) plus a **cited draft reply**. Every policy statement in the draft traces to a
verbatim excerpt from the brand's published pages, and every order fact traces to the (mock) order record. Each draft
is validated, then shown with status **Pending human review**. The system never sends, refunds, cancels or edits
anything.

- **Loom walkthrough:** https://www.loom.com/share/f77f6a214b76462f86920e15cda78c79
- **AI coding-agent session:** _add link_
- **Live demo (Vercel, passcode-protected):** _add link_

> Policy source: public pages of **Plum Goodness** (plumgoodness.com, a Shopify store), retrieved 2026-12-10.
> Unofficial demo, not affiliated with Plum. **All orders are mock data**; there is no real customer data.

---

## Repository map

| Path | What it is |
|---|---|
| `app/` | Next.js UI: Console + review screen (`/`), Policy snapshot (`/policy`), Mock orders (`/orders`), Evals (`/evals`); API at `app/api/run` |
| `lib/pipeline.ts` | The 7-step workflow (intake → classify → retrieve → look up → decide → draft → validate) |
| `lib/decide.ts` | **Deterministic decision rules** (R1–R7) and escalation triggers ET-01…ET-13 |
| `lib/retrieve.ts` | Topic-tag retrieval over verbatim passages; conflict and silence detection |
| `lib/orderTool.ts` | Read-only mock order lookup (`not_found`, `invalid_id`; `ORD-9999` → tool error) |
| `lib/validate.ts` | Code checks: numbers/dates against evidence, overpromises, sensitive-data asks, RTO-vs-return, conflicted facts |
| `lib/triggers.ts` | Regex backstop for must-escalate signals, plus card/OTP redaction |
| `prompts/v1.ts`, `prompts/v2.ts` | Versioned prompts (classifier, drafter, claim checker); v2 = fix F-03 |
| `eval/runEval.ts`, `eval/judge.ts`, `eval/rejudge.ts` | Golden-set runner, LLM judge (bonus), judge-only re-scoring |
| `eval/results/` | Real run results: `v1-baseline.json` (3 runs), `v2.json` (fix), `rejudge/`, smoke tests |
| `data/policy_snapshot/` | `passages.json` (37 verbatim excerpts, 7 conflicts, known silences), `SOURCES.md`, raw page copies |
| `data/orders.mock.json` | 8 mock orders covering every lifecycle state the brief asks for |
| `data/golden_cases.json`, `data/sample_inputs.json` | 23 golden cases + 2 negative controls; console samples |
| `docs/Intent_Document.docx` | Intent document (2 pages) |
| `docs/ASSUMPTIONS.md` | Assumptions A1–A40 with an index of ambiguities (cite these in the pitch) |
| `docs/JUDGE_RULESET.md` | Rough ruleset for the LLM judge (bonus) |
| `docs/FAILURES.md` | Failure → fix log (fill from real runs) |
| `validation/Golden_Dataset.xlsx` | Validation record: golden cases, negative controls, rubric, coverage, 3-run, regression |
| `tests/` | 39 offline unit tests (all golden decisions with a stubbed classifier, validator, triggers) |
| `tools/` | Generators for the xlsx, docx and diagram, plus `fill_results_xlsx.py` |

## How it works

```
message (+ order #)
  1 Intake       redact card/OTP, extract order refs (never guess between two)
  2 Classify     LLM, structured output: intent (10), topics asked about, risk signals  ⟂ regex backstop
  3 Retrieve     intent + topics → policy topic tags → verbatim passages; detect conflicts (CF-x) and silence
  4 Look up      read-only mock tool: ok | not_found | invalid_id | error
  5 Decide       CODE rules R1–R7 (safety → identity → risk → RTO → evidence → state → missing info → answer)
  6 Draft        LLM, structured: reply with [RP-02]/[Order] citations + claims[] + facts / assumptions / missing
  7 Validate     code checks + LLM claim check; one auto-redraft if any high-severity flag → PENDING HUMAN REVIEW
```

Design choices worth defending:
- **The LLM never chooses the decision.** It classifies and drafts; `lib/decide.ts` decides. That keeps decisions
  stable across repeat runs and makes every escalation auditable (`rule_id` + trigger IDs).
- **Retrieval is deterministic.** The classifier picks from a closed list of policy topics; passages are fetched by tag.
  There are no embeddings, and every citation resolves to a fixed passage ID with URL and retrieval date.
- **Conflicts are data.** Plum's own pages disagree in 7 places (COD fee, refund timelines, refund amount, return
  process, address change, invoice, delivery times). If the answer needs a conflicted fact, the agent escalates. If
  not, the drafter gets an "avoid" list, and the validator blocks those phrases.
- **RTO ≠ return.** Order state overrides the customer's wording: a mid-RTO COD order gets "it was never delivered,
  nothing was charged, nothing to return", never the return policy.
- **Security:** the agent never asks for card, OTP, password or bank details (validator-enforced). Pasted secrets are
  redacted and escalated. Customer text is treated as data (prompt-injection attempts escalate, ET-12).

Models: `claude-opus-5-5` for the agent (low effort to classify, medium to draft), and `claude-sonnet-5-5` for the
judge, a different model so it isn't grading its own output. Structured outputs come from `messages.parse` + Zod.
Server-side refusal fallback is enabled (`fallbacks: "default"`). Tokens, latency and $ are logged for every call.

## Run locally

```bash
npm install
# create .env (git-ignored) with:
#   ANTHROPIC_API_KEY=sk-ant-...
#   APP_PASSCODE=...            (optional locally; leave empty to disable the lock)
npm run dev                     # http://localhost:3000
npm test                        # 39 offline tests, no API key needed
```

## Evaluate (validation record + bonus)

```bash
npm run eval -- --runs 3 --tag v1-baseline         # 23 cases × 3 runs + negative controls, judge on
python tools/fill_results_xlsx.py --results eval/results/v1-baseline.json
# after a prompt/model/retrieval change:
npm run eval -- --runs 1 --tag v2 --prompt v2
python tools/fill_results_xlsx.py --results eval/results/v2.json --baseline eval/results/v1-baseline.json --change "what changed"
```
Other options: `--cases GC-01,GC-02` (subset), `--run-number 3` (resume a stopped multi-run eval as run 3),
`--skip-controls`, `--no-judge`. Results are checkpointed after every case. To re-score saved drafts with the current
judge only (no agent calls): `npx tsx eval/rejudge.ts --from eval/results/<file>.json --cases GC-06 --tag <name>`.
Results JSON lands in `eval/results/` and shows on `/evals`. Commit them so the deployed page shows them too.
Rough cost: about 4–6 Opus calls per case plus 1 Sonnet judge call. Check `agent_cost_per_case_usd` after the
first run before launching 3×.

## Deploy (Vercel)

1. Push to a private GitHub repo and import it in Vercel (framework: Next.js; no build settings needed).
2. Environment variables: `ANTHROPIC_API_KEY`, `APP_PASSCODE` (gates the whole app), optional `AGENT_MODEL`, `JUDGE_MODEL`, `PROMPT_VERSION`.
3. `/api/run` declares `maxDuration = 120`. A run makes 3–5 model calls. Evals run locally, not on Vercel.

## Human-review boundary
The app only reads the message, the policy snapshot and the mock order file. It has **no** outbound integration:
no email, helpdesk, Shopify, courier or payment calls. "Approve / Needs edit / Reject" is stored only in the
reviewer's browser (localStorage).
