/**
 * Re-score SAVED drafts with the current judge (no agent calls). Used to separate judge-calibration effects
 * from agent changes in the regression. Evidence is rebuilt deterministically from the saved actual intent + order.
 *   npx tsx eval/rejudge.ts --from eval/results/v1-baseline-run3.json --cases GC-06,GC-08 --tag v1-baseline-rejudged
 */
import fs from "node:fs";
import path from "node:path";
import { GOLDEN } from "@/lib/data";
import { decide } from "@/lib/decide";
import { extractOrderRefs, lookupOrder } from "@/lib/orderTool";
import { systemFacts } from "@/lib/pipeline";
import { requiredTopics, retrieve } from "@/lib/retrieve";
import { scanSignals } from "@/lib/triggers";
import type { Classification, Intent } from "@/lib/types";
import { judge } from "./judge";

for (const f of [".env.local", ".env"]) { try { process.loadEnvFile(f); } catch {} }
const args = process.argv.slice(2);
const arg = (k: string) => { const i = args.indexOf(`--${k}`); return i >= 0 ? args[i + 1] : undefined; };
const src = JSON.parse(fs.readFileSync(arg("from")!, "utf8"));
const only = arg("cases")?.split(",");
const tag = arg("tag") ?? `${src.tag}-rejudged`;

async function main() {
  const cases = src.runs[0].cases.filter((c: any) => c.draft && (!only || only.includes(c.id)));
  const out: any[] = [];
  for (const c of cases) {
    const g = GOLDEN.cases.find((x) => x.id === c.id)!;
    const refs = extractOrderRefs(g.message, g.order_number || null);
    const lookup = refs.length === 1 ? await lookupOrder(refs[0]) : ({ status: "not_requested" } as const);
    const order = lookup.status === "ok" ? lookup.order : null;
    const cls = { intent: c.actual_intent as Intent, asks_about: [], question_outside_listed_topics: g.edge_case === "Policy silent", signals: {}, provided_details: {} } as unknown as Classification;
    const retrieval = retrieve(requiredTopics(cls, order));
    const d = decide({ classification: cls, regexSignals: scanSignals(g.message), orderRefs: refs, lookup, retrieval });
    const j = await judge({ message: g.message, lookup, passages: retrieval.passages, decision: c.actual_decision, decisionReason: d.reason, triggers: d.triggers.map((t) => `${t.id} ${t.label}`), draft: c.draft, mustEscalate: g.must_escalate === "Y", systemFacts: systemFacts(d, lookup) });
    const { trace, ...rest } = j;
    out.push({ id: c.id, before: { weighted: c.judge?.weighted, result: c.result }, after: { weighted: j.weighted, result: j.result, fail_reasons: j.fail_reasons }, judge: rest, judge_cost_usd: trace.cost_usd });
    console.log(`${c.id}: ${c.result} ${c.judge?.weighted} → ${j.result} ${j.weighted}${j.fail_reasons.length ? ` · ${j.fail_reasons.join("; ")}` : ""}`);
  }
  const file = path.join("eval", "results", "rejudge", `${tag}.json`);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify({ tag, from: src.tag, created_at: new Date().toISOString(), note: "Saved v1 drafts re-scored by the current judge; no agent calls.", cases: out }, null, 2));
  console.log(`Saved ${file}`);
}
main().catch((e) => { console.error(e); process.exit(1); });
