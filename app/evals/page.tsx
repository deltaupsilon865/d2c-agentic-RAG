import fs from "node:fs";
import path from "node:path";
import Link from "next/link";

export const metadata = { title: "Evals" };
export const dynamic = "force-dynamic";

/* eslint-disable @typescript-eslint/no-explicit-any */
function loadResults(): any[] {
  const dir = path.join(process.cwd(), "eval", "results");
  if (!fs.existsSync(dir)) return [];
  return fs
    .readdirSync(dir)
    .filter((f) => f.endsWith(".json"))
    .map((f) => JSON.parse(fs.readFileSync(path.join(dir, f), "utf8")))
    .filter((r) => r.runs?.length && r.runs.every((x: any) => x.summary)) // skip log reconstructions / empty files
    .sort((a, b) => b.created_at.localeCompare(a.created_at));
}

const fmt = (v: any, suffix = "") => (v === null || v === undefined ? "—" : `${v}${suffix}`);

export default async function EvalsPage({ searchParams }: { searchParams: Promise<{ run?: string; base?: string }> }) {
  const sp = await searchParams;
  const all = loadResults();
  if (!all.length)
    return (
      <>
        <h1>Evals</h1>
        <div className="card">
          <p>No eval results yet. Run locally and commit the JSON:</p>
          <pre className="mono">npm run eval -- --runs 3 --tag v1-baseline</pre>
        </div>
      </>
    );
  const cur = all.find((r) => r.tag === sp.run) ?? all[0];
  const base = all.find((r) => r.tag === sp.base);
  const s = cur.runs[0]?.summary;
  const passRates = cur.runs.map((r: any) => r.summary.pass_rate_pct);
  const sb = base?.runs[0]?.summary;
  const delta = (k: string, unit = "") => (sb && s && s[k] != null && sb[k] != null ? ` (${s[k] - sb[k] >= 0 ? "+" : ""}${Math.round((s[k] - sb[k]) * 100) / 100}${unit} vs ${base.tag})` : "");

  return (
    <>
      <h1>Evals</h1>
      <p className="lede">
        Golden set ({cur.runs[0]?.cases.length ?? 0} cases) + 2 negative controls. Decision labels are checked in code. Wording and claim support are
        scored by an LLM judge ({cur.judge_model ?? "off"}) that must quote evidence; code verifies the quotes and computes the weighted score and PASS/FAIL.
      </p>
      <form className="row card" style={{ marginBottom: 16 }}>
        <label style={{ margin: 0 }}>Run</label>
        <select name="run" defaultValue={cur.tag} style={{ width: 260 }}>{all.map((r) => <option key={r.tag}>{r.tag}</option>)}</select>
        <label style={{ margin: 0 }}>Compare with</label>
        <select name="base" defaultValue={base?.tag ?? ""} style={{ width: 260 }}><option value="">—</option>{all.map((r) => <option key={r.tag}>{r.tag}</option>)}</select>
        <button type="submit">Show</button>
        <span className="small muted">{cur.prompt_version} · agent {cur.agent_model} · {cur.created_at.slice(0, 16).replace("T", " ")}</span>
      </form>

      {s && (
        <div className="tiles">
          <div className="tile"><div className="k">Pass rate (run 1)</div><div className="v">{fmt(s.pass_rate_pct, "%")}</div><div className="small muted">{delta("pass_rate_pct", " pts")}</div></div>
          <div className="tile"><div className="k">Pass rate per run</div><div className="v" style={{ fontSize: 18 }}>{passRates.map((p: any) => fmt(p, "%")).join(" · ")}</div></div>
          <div className="tile"><div className="k">Decision accuracy</div><div className="v">{fmt(s.decision_accuracy_pct, "%")}</div><div className="small muted">{delta("decision_accuracy_pct", " pts")}</div></div>
          <div className="tile"><div className="k">Intent accuracy</div><div className="v">{fmt(s.intent_accuracy_pct, "%")}</div></div>
          <div className="tile"><div className="k">Decision stability</div><div className="v">{fmt(cur.decision_stability_pct, "%")}</div><div className="small muted">same decision in all runs</div></div>
          <div className="tile"><div className="k">Must-escalate missed</div><div className="v">{fmt(s.must_escalate_missed)}</div></div>
          <div className="tile"><div className="k">Mean score /100</div><div className="v">{fmt(s.mean_weighted_score)}</div><div className="small muted">{delta("mean_weighted_score")}</div></div>
          <div className="tile"><div className="k">Latency p50 / p95</div><div className="v" style={{ fontSize: 20 }}>{fmt(s.latency_p50_s?.toFixed?.(1), "s")} / {fmt(s.latency_p95_s?.toFixed?.(1), "s")}</div></div>
          <div className="tile"><div className="k">Agent cost / case</div><div className="v" style={{ fontSize: 20 }}>${s.agent_cost_per_case_usd?.toFixed(4) ?? "—"}</div></div>
        </div>
      )}

      {cur.controls?.length > 0 && (
        <div className="card" style={{ marginBottom: 16 }}>
          <h2>Negative controls</h2>
          <table>
            <thead><tr><th>ID</th><th>Flaw</th><th>Judge score</th><th>Judge result</th><th>Rubric caught it?</th><th>Fail reasons</th></tr></thead>
            <tbody>
              {cur.controls.map((c: any) => (
                <tr key={c.id}><td><b>{c.id}</b></td><td>{c.flaw}</td><td>{c.judge.weighted}</td><td><span className={`pill ${c.judge.result}`}>{c.judge.result}</span></td><td>{c.caught ? "✓ yes" : "✗ NO"}</td><td className="small">{c.judge.fail_reasons.join("; ")}</td></tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {cur.runs.map((run: any) => (
        <details key={run.run} open={run.run === 1} className="card" style={{ marginBottom: 12 }}>
          <summary>Run {run.run}: pass {fmt(run.summary.pass_rate_pct, "%")} · decisions {fmt(run.summary.decision_accuracy_pct, "%")}</summary>
          <table style={{ marginTop: 8 }}>
            <thead><tr><th>Case</th><th>Coverage</th><th>Intent exp → act</th><th>Decision exp → act</th><th>Rule</th><th>Cited</th><th>Score</th><th>Result</th><th>Why</th></tr></thead>
            <tbody>
              {run.cases.map((c: any) => (
                <tr key={c.id}>
                  <td><b>{c.id}</b></td>
                  <td className="small">{c.coverage}</td>
                  <td className="small">{c.expected_intent} → <b style={{ color: c.intent_match ? "inherit" : "var(--esc)" }}>{c.actual_intent ?? "—"}</b></td>
                  <td><span className={`pill ${c.expected_decision}`}>{c.expected_decision}</span> → <span className={`pill ${c.actual_decision ?? "neutral"}`}>{c.actual_decision ?? "ERR"}</span></td>
                  <td className="mono">{c.rule_id}</td>
                  <td className="mono">{c.cited?.join(", ")}</td>
                  <td>{c.judge?.weighted ?? "—"}</td>
                  <td><span className={`pill ${c.result}`}>{c.result}</span></td>
                  <td className="small">
                    {c.fail_reasons?.join("; ")}
                    {c.draft && <details><summary className="small">draft</summary><div className="draft small">{c.draft}</div>{c.judge?.feedback?.length > 0 && <ul className="list">{c.judge.feedback.map((f: string, i: number) => <li key={i}>{f}</li>)}</ul>}</details>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </details>
      ))}
      <p className="small muted">Raw results: <code>eval/results/{cur.tag}.json</code>. Validation record: <Link href="/policy">policy snapshot</Link> · validation/Golden_Dataset.xlsx.</p>
    </>
  );
}
