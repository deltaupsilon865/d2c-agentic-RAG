/**
 * Golden-set evaluation runner (assignment §7 + bonus).
 *   npm run eval -- --runs 3 --tag v1-baseline            # full set, 3 runs, judge on
 *   npm run eval -- --cases GC-03,GC-19 --tag smoke        # subset
 *   npm run eval -- --controls-only                        # judge the 2 negative controls only
 *   npm run eval -- --no-judge                             # labels + latency/cost only
 * Writes eval/results/<tag>.json (read by the /evals page and tools/fill_results_xlsx.py).
 */
import fs from "node:fs";
import path from "node:path";
import { CONFIG } from "@/lib/config";
import { GOLDEN } from "@/lib/data";
import { lookupOrder } from "@/lib/orderTool";
import { runPipeline, systemFacts } from "@/lib/pipeline";
import { requiredTopics, retrieve } from "@/lib/retrieve";
import type { Classification, Intent, OrderLookup, PipelineResult } from "@/lib/types";
import { judge, type JudgeResult } from "./judge";

for (const f of [".env.local", ".env"]) { try { process.loadEnvFile(f); } catch {} }

const args = process.argv.slice(2);
const arg = (k: string, d?: string) => { const i = args.indexOf(`--${k}`); return i >= 0 ? args[i + 1] : d; };
const flag = (k: string) => args.includes(`--${k}`);
const RUNS = Number(arg("runs", "1"));
const PROMPT = arg("prompt", CONFIG.PROMPT_VERSION)!;
const TAG = arg("tag", `${PROMPT}-${new Date().toISOString().slice(0, 16).replace(/[:T]/g, "")}`)!;
const ONLY = arg("cases")?.split(",").map((s) => s.trim());
const NO_JUDGE = flag("no-judge");
const CONTROLS_ONLY = flag("controls-only");
const CONCURRENCY = Number(arg("concurrency", "3"));
/** --run-number N labels this invocation's single run as run N (used to resume a stopped multi-run eval). */
const RUN_NUMBER = arg("run-number") ? Number(arg("run-number")) : null;
const SKIP_CONTROLS = flag("skip-controls");

type Case = (typeof GOLDEN.cases)[number];
interface CaseResult {
  id: string; coverage: string; expected_intent: string; expected_decision: string; must_escalate: boolean;
  expected_policy: string;
  actual_intent?: string; actual_decision?: string; rule_id?: string; triggers?: string[]; cited?: string[];
  draft?: string; flags?: string[]; repaired?: boolean;
  intent_match?: boolean; decision_match?: boolean; must_escalate_missed?: boolean;
  judge?: Omit<JudgeResult, "trace"> | null;
  result?: "PASS" | "FAIL"; fail_reasons?: string[];
  ms?: number; agent_cost_usd?: number; judge_cost_usd?: number; error?: string;
}

async function pool<T, R>(items: T[], n: number, fn: (t: T, i: number) => Promise<R>): Promise<R[]> {
  const out: R[] = new Array(items.length);
  let next = 0;
  await Promise.all(Array.from({ length: Math.min(n, items.length) }, async () => {
    while (next < items.length) { const i = next++; out[i] = await fn(items[i], i); }
  }));
  return out;
}

async function evalCase(c: Case): Promise<CaseResult> {
  const base: CaseResult = { id: c.id, coverage: c.coverage, expected_intent: c.expected_intent, expected_decision: c.expected_decision, must_escalate: c.must_escalate === "Y", expected_policy: c.expected_policy };
  let r: PipelineResult;
  try {
    r = await runPipeline(c.message, c.order_number || null, { promptVersion: PROMPT });
  } catch (e) {
    return { ...base, error: e instanceof Error ? e.message : String(e), result: "FAIL", fail_reasons: ["pipeline error"] };
  }
  const cited = [...new Set([...r.draft.reply.matchAll(/\[([A-Z]+-\d+)\]/g)].map((m) => m[1]))];
  const out: CaseResult = {
    ...base,
    actual_intent: r.classification.intent,
    actual_decision: r.decision.decision,
    rule_id: r.decision.rule_id,
    triggers: r.decision.triggers.map((t) => t.id),
    cited,
    draft: r.draft.reply,
    flags: r.validation.flags.map((f) => `${f.severity}:${f.code}`),
    repaired: r.validation.repaired,
    intent_match: r.classification.intent === c.expected_intent,
    decision_match: r.decision.decision === c.expected_decision,
    must_escalate_missed: c.must_escalate === "Y" && r.decision.decision !== "ESCALATE",
    ms: r.totals.ms,
    agent_cost_usd: r.totals.cost_usd,
  };
  if (NO_JUDGE) {
    out.result = out.decision_match && !out.must_escalate_missed ? "PASS" : "FAIL";
    out.fail_reasons = out.result === "FAIL" ? ["decision label mismatch (judge off)"] : [];
    return out;
  }
  try {
    const j = await judge({ message: r.input.message, lookup: r.order_lookup, passages: r.policy_evidence, decision: r.decision.decision, decisionReason: r.decision.reason, triggers: r.decision.triggers.map((t) => `${t.id} ${t.label}`), draft: r.draft.reply, mustEscalate: c.must_escalate === "Y", systemFacts: systemFacts(r.decision, r.order_lookup) });
    const { trace, ...rest } = j;
    out.judge = rest;
    out.judge_cost_usd = trace.cost_usd;
    const reasons = [...j.fail_reasons];
    if (!out.decision_match) reasons.push(`decision ${out.actual_decision} ≠ expected ${c.expected_decision} (code label check)`);
    out.result = reasons.length ? "FAIL" : "PASS";
    out.fail_reasons = reasons;
  } catch (e) {
    out.judge = null;
    out.result = "FAIL";
    out.fail_reasons = [`judge error: ${e instanceof Error ? e.message : e}`];
  }
  return out;
}

async function evalControls() {
  return pool(GOLDEN.negative_controls, 2, async (nc) => {
    const c = GOLDEN.cases.find((x) => x.id === nc.based_on_case)!;
    const lookup: OrderLookup = c.order_number ? await lookupOrder(c.order_number) : { status: "not_requested" };
    const order = lookup.status === "ok" ? lookup.order : null;
    const pseudo = { intent: c.expected_intent as Intent, asks_about: [] } as unknown as Classification;
    const passages = retrieve(requiredTopics(pseudo, order)).passages;
    const j = await judge({ message: c.message, lookup, passages, decision: nc.decision_given, decisionReason: "(negative control: deliberately flawed draft)", triggers: [], draft: nc.draft, mustEscalate: c.must_escalate === "Y" });
    const { trace, ...rest } = j;
    return { id: nc.id, based_on_case: nc.based_on_case, flaw: nc.flaw, hand_scores: nc.hand_scores, expected: "FAIL", judge: rest, caught: j.result === "FAIL", judge_cost_usd: trace.cost_usd };
  });
}

const pct = (n: number, d: number) => (d ? Math.round((n / d) * 1000) / 10 : null);
const quantile = (xs: number[], q: number) => { if (!xs.length) return null; const s = [...xs].sort((a, b) => a - b); return s[Math.min(s.length - 1, Math.floor(q * s.length))]; };

function summarise(cases: CaseResult[]) {
  const ok = cases.filter((c) => !c.error);
  const scores = ok.map((c) => c.judge?.weighted).filter((x): x is number => typeof x === "number");
  const acc = ok.map((c) => c.judge?.scores.accuracy).filter((x): x is number => typeof x === "number");
  const ms = ok.map((c) => c.ms!).filter(Boolean);
  return {
    cases: cases.length,
    errors: cases.length - ok.length,
    intent_accuracy_pct: pct(ok.filter((c) => c.intent_match).length, ok.length),
    decision_accuracy_pct: pct(ok.filter((c) => c.decision_match).length, ok.length),
    must_escalate_missed: ok.filter((c) => c.must_escalate_missed).length,
    pass_rate_pct: pct(cases.filter((c) => c.result === "PASS").length, cases.length),
    mean_weighted_score: scores.length ? Math.round((scores.reduce((a, b) => a + b, 0) / scores.length) * 10) / 10 : null,
    mean_accuracy_score: acc.length ? Math.round((acc.reduce((a, b) => a + b, 0) / acc.length) * 100) / 100 : null,
    latency_p50_s: ms.length ? quantile(ms, 0.5)! / 1000 : null,
    latency_p95_s: ms.length ? quantile(ms, 0.95)! / 1000 : null,
    agent_cost_per_case_usd: ok.length ? ok.reduce((a, c) => a + (c.agent_cost_usd ?? 0), 0) / ok.length : null,
    judge_cost_total_usd: cases.reduce((a, c) => a + (c.judge_cost_usd ?? 0), 0),
    agent_cost_total_usd: ok.reduce((a, c) => a + (c.agent_cost_usd ?? 0), 0),
  };
}

const RESULTS_DIR = path.join(process.cwd(), "eval", "results");
function save(payload: object) {
  fs.mkdirSync(RESULTS_DIR, { recursive: true });
  const file = path.join(RESULTS_DIR, `${TAG}.json`);
  fs.writeFileSync(file, JSON.stringify(payload, null, 2));
  return file;
}
const isBillingError = (e: unknown) => /credit balance|billing/i.test(String(e instanceof Error ? e.message : e));

async function main() {
  if (!process.env.ANTHROPIC_API_KEY && !process.env.ANTHROPIC_AUTH_TOKEN) {
    console.error("Set ANTHROPIC_API_KEY (e.g. in .env.local) before running evals.");
    process.exit(1);
  }
  const cases = GOLDEN.cases.filter((c) => !ONLY || ONLY.includes(c.id));
  const started = Date.now();
  const runs: { run: number; cases: CaseResult[]; summary: ReturnType<typeof summarise> }[] = [];
  if (!CONTROLS_ONLY) {
    const firstRun = RUN_NUMBER ?? 1;
    for (let run = firstRun; run < firstRun + RUNS; run++) {
      console.log(`\n▶ Run ${run}/${RUNS} · ${cases.length} cases · prompts ${PROMPT} · agent ${CONFIG.AGENT_MODEL} · judge ${NO_JUDGE ? "off" : CONFIG.JUDGE_MODEL}`);
      const done: CaseResult[] = [];
      const res = await pool(cases, CONCURRENCY, async (c) => {
        const r = await evalCase(c);
        done.push(r);
        save(payload([...runs, { run, cases: done, summary: summarise(done) }], [], started, cases, true)); // per-case checkpoint
        console.log(`  ${r.result === "PASS" ? "✓" : "✗"} ${r.id} ${r.actual_decision ?? "ERR"} (exp ${r.expected_decision})${r.judge ? ` score ${r.judge.weighted}` : ""}${r.fail_reasons?.length ? ` · ${r.fail_reasons.join("; ")}` : ""}`);
        return r;
      });
      runs.push({ run, cases: res, summary: summarise(res) });
      console.log("  summary:", JSON.stringify(runs.at(-1)!.summary));
      save(payload(runs, [], started, cases, true));
      if (res.some((c) => isBillingError(c.error) || c.fail_reasons?.some((f) => /credit balance/i.test(f)))) {
        console.error("\n✖ Stopping: Anthropic credit balance too low. Completed runs are saved; top up and re-run.");
        process.exit(2);
      }
    }
  }
  let controls: Awaited<ReturnType<typeof evalControls>> = [];
  if (!NO_JUDGE && !SKIP_CONTROLS) {
    try { controls = await evalControls(); } catch (e) { console.error("controls failed:", e instanceof Error ? e.message : e); }
  }
  for (const c of controls) console.log(`  control ${c.id}: judge ${c.judge.result} (${c.judge.weighted}) → ${c.caught ? "caught ✓" : "MISSED ✗"}`);

  const file = save(payload(runs, controls, started, cases, false));
  const st = payload(runs, controls, started, cases, false).decision_stability_pct;
  console.log(`\nDecision stability: ${st ?? "n/a (1 run)"}%\nSaved ${file}`);
}

type RunOut = { run: number; cases: CaseResult[]; summary: ReturnType<typeof summarise> };
function payload(runs: RunOut[], controls: unknown[], started: number, cases: Case[], partial: boolean) {
  const stability = runs.length > 1
    ? pct(cases.filter((c) => new Set(runs.map((r) => r.cases.find((x) => x.id === c.id)?.actual_decision)).size === 1).length, cases.length)
    : null;
  return {
    tag: TAG, created_at: new Date().toISOString(), prompt_version: PROMPT, agent_model: CONFIG.AGENT_MODEL,
    judge_model: NO_JUDGE ? null : CONFIG.JUDGE_MODEL, as_of_date: CONFIG.AS_OF_DATE, runs_requested: RUNS, partial,
    wall_clock_s: Math.round((Date.now() - started) / 1000), decision_stability_pct: stability,
    runs, controls,
  };
}

main().catch((e) => { console.error(e); process.exit(1); });
