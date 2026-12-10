"use client";

import { useEffect, useState } from "react";
import type { PipelineResult } from "@/lib/types";
import Review from "./Review";

type Sample = { id: string; label: string; message: string; order_number: string | null };
const STEPS = ["Intake", "Classify intent", "Retrieve policy", "Look up order", "Decide", "Draft reply", "Validate claims"];
const HISTORY_KEY = "d2c-agent-history";

export default function Console({ samples }: { samples: Sample[] }) {
  const [message, setMessage] = useState("");
  const [orderNumber, setOrderNumber] = useState("");
  const [loading, setLoading] = useState(false);
  const [step, setStep] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<PipelineResult | null>(null);
  const [history, setHistory] = useState<PipelineResult[]>([]);

  useEffect(() => {
    try {
      setHistory(JSON.parse(localStorage.getItem(HISTORY_KEY) || "[]"));
    } catch {}
  }, []);

  useEffect(() => {
    if (!loading) return;
    const t = setInterval(() => setStep((s) => Math.min(s + 1, STEPS.length - 1)), 2200);
    return () => clearInterval(t);
  }, [loading]);

  const loadSample = (id: string) => {
    const s = samples.find((x) => x.id === id);
    if (!s) return;
    setMessage(s.message);
    setOrderNumber(s.order_number ?? "");
  };

  const run = async () => {
    setLoading(true);
    setStep(0);
    setError(null);
    setResult(null);
    try {
      const res = await fetch("/api/run", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ message, order_number: orderNumber || null }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
      setResult(data);
      const h = [data, ...history].slice(0, 10);
      setHistory(h);
      localStorage.setItem(HISTORY_KEY, JSON.stringify(h));
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="stack">
      <div className="card stack">
        <div className="input-grid">
          <div className="stack">
            <div>
              <label htmlFor="sample">Load a sample (golden cases)</label>
              <select id="sample" defaultValue="" onChange={(e) => loadSample(e.target.value)}>
                <option value="" disabled>
                  Choose a scenario…
                </option>
                {samples.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.id} · {s.label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="ord">Order number (optional)</label>
              <input id="ord" value={orderNumber} onChange={(e) => setOrderNumber(e.target.value)} placeholder="ORD-1001" />
            </div>
          </div>
          <div className="stack">
            <div>
              <label htmlFor="msg">Customer message</label>
              <textarea id="msg" value={message} onChange={(e) => setMessage(e.target.value)} placeholder="e.g. Where is my order ORD-1001?" />
            </div>
            <div className="row">
              <button onClick={run} disabled={loading || message.trim().length < 3}>
                {loading ? "Running…" : "Run agent"}
              </button>
              <button className="ghost" onClick={() => { setMessage(""); setOrderNumber(""); setResult(null); setError(null); }} disabled={loading}>
                Clear
              </button>
            </div>
          </div>
        </div>
        <p className="small muted">
          Mock orders: ORD-1001 … ORD-1008. ORD-9999 simulates a lookup failure. Never paste real card numbers or OTPs; they are
          redacted and escalated.
        </p>
        {history.length > 0 && (
          <details>
            <summary className="small">Recent runs ({history.length}, stored in this browser only)</summary>
            <ul className="list small">
              {history.map((h) => (
                <li key={h.request_id}>
                  <a href="#" onClick={(e) => { e.preventDefault(); setResult(h); }}>
                    <span className={`pill ${h.decision.decision}`}>{h.decision.decision}</span> {h.input.message.slice(0, 60)}…
                  </a>
                </li>
              ))}
            </ul>
          </details>
        )}
      </div>

      <div>
        {loading && (
          <div className="card">
            <h3>Running pipeline</h3>
            <ul className="steps">
              {STEPS.map((s, i) => (
                <li key={s} className={i > step ? "muted" : ""}>
                  {i < step ? "✓" : i === step ? <span className="spinner" /> : "○"} &nbsp;{i + 1}. {s}
                </li>
              ))}
            </ul>
            <p className="small muted">Usually 15–40 seconds (3–5 model calls).</p>
          </div>
        )}
        {error && (
          <div className="card flag high">
            <b>Run failed:</b> {error}
          </div>
        )}
        {!loading && !result && !error && (
          <div className="card muted">The review screen appears here: decision, cited draft, evidence, and validation flags.</div>
        )}
      </div>
      {result && <Review r={result} />}
    </div>
  );
}
