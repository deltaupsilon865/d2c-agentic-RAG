"use client";

import { Fragment, useEffect, useState } from "react";
import type { PipelineResult } from "@/lib/types";

const REVIEW_KEY = "d2c-agent-reviews";

/** Render [RP-02] / [Order] citations as chips that link to the evidence. */
function Cited({ text }: { text: string }) {
  const parts = text.split(/(\[[^\]]+\])/g);
  return (
    <>
      {parts.map((p, i) => {
        const m = p.match(/^\[([^\]]+)\]$/);
        if (!m) return <Fragment key={i}>{p}</Fragment>;
        return m[1]
          .split(/,\s*/)
          .map((id, j) =>
            /^system$/i.test(id) ? (
              <span key={`${i}-${j}`} className="chip order" title="What the system checked (lookup status, policy coverage)">System</span>
            ) : /^order$/i.test(id) ? (
              <a key={`${i}-${j}`} className="chip order" href="#order-record">Order</a>
            ) : (
              <a key={`${i}-${j}`} className="chip" href={`/policy#${id}`} target="_blank" rel="noreferrer">{id}</a>
            ),
          );
      })}
    </>
  );
}

export default function Review({ r }: { r: PipelineResult }) {
  const d = r.decision;
  const [note, setNote] = useState("");
  const [saved, setSaved] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    const all = JSON.parse(localStorage.getItem(REVIEW_KEY) || "{}");
    setSaved(all[r.request_id]?.verdict ?? null);
    setNote(all[r.request_id]?.note ?? "");
  }, [r.request_id]);

  const record = (verdict: string) => {
    const all = JSON.parse(localStorage.getItem(REVIEW_KEY) || "{}");
    all[r.request_id] = { verdict, note, at: new Date().toISOString() };
    localStorage.setItem(REVIEW_KEY, JSON.stringify(all));
    setSaved(verdict);
  };

  const lookup = r.order_lookup;
  const order = lookup.status === "ok" ? lookup.order : null;
  const high = r.validation.flags.filter((f) => f.severity === "high").length;

  return (
    <section>
      <div className="banner">
        <span className="pending">⏸ PENDING HUMAN REVIEW</span>
        <span className={`pill ${d.decision}`}>{d.decision}</span>
        <span>
          <b>{d.rule_id}</b> · {d.reason}
        </span>
        <span className="muted small" style={{ marginLeft: "auto" }}>
          intent <code>{r.classification.intent}</code> ({Math.round(r.classification.confidence * 100)}%) · {(r.totals.ms / 1000).toFixed(1)}s · $
          {r.totals.cost_usd.toFixed(4)} · prompts {r.prompt_version}
        </span>
      </div>

      <div className="grid-review">
        {/* LEFT: how the decision was made */}
        <div className="stack">
          <div className="card">
            <h3>Escalation triggers</h3>
            {d.triggers.length ? (
              <ul className="list small">
                {d.triggers.map((t, i) => (
                  <li key={i}>
                    <b>{t.id}</b> {t.label}
                    <div className="muted">{t.evidence}</div>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="small muted">None fired.</p>
            )}
          </div>
          <div className="card">
            <h3>Pipeline trace</h3>
            <table className="trace small">
              <tbody>
                {r.trace.map((s, i) => (
                  <tr key={i}>
                    <td>
                      {s.step}
                      {s.note && <div className="muted">{s.note}</div>}
                    </td>
                    <td className="mono">{s.ms}ms</td>
                    <td className="mono">{s.cost_usd ? `$${s.cost_usd.toFixed(4)}` : ""}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="small muted">
              Tokens in/out: {r.totals.input_tokens}/{r.totals.output_tokens}
            </p>
          </div>
          <div className="card small">
            <h3>Classifier</h3>
            <div>{r.classification.summary}</div>
            <div className="muted">asks about: {r.classification.asks_about.join(", ") || "—"}</div>
            <div className="muted">policy topics used: {d.required_topics.join(", ") || "—"}</div>
            {d.state_note && <div className="flag medium" style={{ marginTop: 8 }}>{d.state_note}</div>}
          </div>
        </div>

        {/* CENTER: the draft */}
        <div className="stack">
          <div className="card">
            <div className="row" style={{ justifyContent: "space-between" }}>
              <h2>Draft reply</h2>
              <span className="small">
                {r.validation.passed ? <span className="ok">✓ validation passed</span> : <span style={{ color: "var(--esc)", fontWeight: 700 }}>⚠ {high} high-severity flag(s)</span>}
                {r.validation.repaired && <span className="muted"> · auto-redrafted once</span>}
              </span>
            </div>
            <div className="draft">
              <Cited text={r.draft.reply} />
            </div>
            <div className="row" style={{ marginTop: 12 }}>
              <button className="ghost" onClick={() => { navigator.clipboard.writeText(r.draft.reply); setCopied(true); setTimeout(() => setCopied(false), 1500); }}>
                {copied ? "Copied" : "Copy draft"}
              </button>
            </div>
          </div>

          <div className="card">
            <h3>Claim check</h3>
            <table>
              <thead>
                <tr>
                  <th>Claim</th>
                  <th>Kind</th>
                  <th>Cites</th>
                  <th>Verdict</th>
                </tr>
              </thead>
              <tbody>
                {r.draft.claims.map((c, i) => {
                  const chk = r.validation.claim_checks.find((x) => x.claim.trim() === c.text.trim()) ?? r.validation.claim_checks[r.draft.claims.filter((y) => y.kind !== "general").indexOf(c)];
                  return (
                    <tr key={i}>
                      <td>{c.text}</td>
                      <td className="small">{c.kind}</td>
                      <td className="mono">{c.evidence_ids.join(", ") || "—"}</td>
                      <td className="small">
                        {c.kind === "general" ? <span className="muted">general</span> : chk ? (
                          <span className={chk.verdict === "supported" ? "ok" : ""} style={chk.verdict !== "supported" ? { color: "var(--esc)", fontWeight: 700 } : undefined} title={chk.note}>
                            {chk.verdict}
                          </span>
                        ) : "—"}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <div className="card">
            <h3>Reviewer action (stored only in this browser)</h3>
            <textarea style={{ minHeight: 60 }} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Review note (optional)" />
            <div className="row" style={{ marginTop: 8 }}>
              <button onClick={() => record("approved")}>Approve draft</button>
              <button className="ghost" onClick={() => record("needs-edit")}>Needs edit</button>
              <button className="ghost" onClick={() => record("rejected")}>Reject</button>
              {saved && <span className="small muted">Recorded: <b>{saved}</b>. The system does not send anything; the human sends from the helpdesk.</span>}
            </div>
          </div>
        </div>

        {/* RIGHT: evidence */}
        <div className="stack">
          <div className="card small">
            <h3>Verified facts</h3>
            {r.draft.verified_facts.length ? <ul className="list">{r.draft.verified_facts.map((x, i) => <li key={i}>{x}</li>)}</ul> : <p className="muted">None.</p>}
            <h3 style={{ marginTop: 12 }}>Assumptions</h3>
            {r.draft.assumptions.length ? <ul className="list">{r.draft.assumptions.map((x, i) => <li key={i}>{x}</li>)}</ul> : <p className="muted">None.</p>}
            <h3 style={{ marginTop: 12 }}>Missing information</h3>
            {[...new Set([...d.missing_info, ...r.draft.missing_info])].length ? (
              <ul className="list">{[...new Set([...d.missing_info, ...r.draft.missing_info])].map((x, i) => <li key={i}>{x}</li>)}</ul>
            ) : <p className="muted">None.</p>}
          </div>

          <div className="card small">
            <h3>Validation flags</h3>
            {r.validation.flags.length ? (
              <div className="stack">{r.validation.flags.map((f, i) => <div key={i} className={`flag ${f.severity}`}><b>{f.code}</b> · {f.message}</div>)}</div>
            ) : <p className="ok">No flags.</p>}
          </div>

          <div className="card small">
            <h3>Policy evidence ({r.policy_evidence.length})</h3>
            {d.conflicts.length > 0 && (
              <div className="flag high" style={{ marginBottom: 8 }}>
                {d.conflicts.map((c) => <div key={c.id}><b>{c.id}</b> {c.summary}</div>)}
              </div>
            )}
            {d.policy_silent && <div className="flag medium" style={{ marginBottom: 8 }}>Policy is silent on what was asked.</div>}
            {r.policy_evidence.map((p) => (
              <details key={p.id}>
                <summary><span className="chip">{p.id}</span> {p.section}</summary>
                <div className="excerpt">{p.excerpt}</div>
                <div className="muted"><a href={p.source_url} target="_blank" rel="noreferrer">{p.source_url}</a> · retrieved {p.retrieved_on}</div>
              </details>
            ))}
            {r.policy_evidence.length === 0 && <p className="muted">No policy passages needed or found.</p>}
          </div>

          <div className="card small anchor-target" id="order-record">
            <h3>Order lookup · {lookup.status}</h3>
            {order ? (
              <>
                <div><b>{order.order_id}</b> <span className="pill neutral">MOCK</span> {order.fulfillment.status} · {order.payment.method} ({order.payment.status}) · ₹{order.order_total.toLocaleString("en-IN")}</div>
                <details><summary>Full record</summary><pre className="mono" style={{ whiteSpace: "pre-wrap" }}>{JSON.stringify(order, null, 1)}</pre></details>
              </>
            ) : (
              <p className="muted">{lookup.status === "not_requested" ? "No single order number to look up." : `Order could not be verified (${lookup.status}).`}</p>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
