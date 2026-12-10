import { CONFLICTS, KNOWN_SILENCES, PASSAGES, POLICY_META } from "@/lib/data";

export const metadata = { title: "Policy snapshot" };

export default function PolicyPage() {
  const pages = POLICY_META.pages as Record<string, { title: string; url: string; note?: string }>;
  return (
    <>
      <h1>Policy snapshot</h1>
      <p className="lede">
        {POLICY_META.brand} The agent may only state policy that appears here, verbatim, cited by ID. Retrieved {POLICY_META.retrieved_on}.{" "}
        {POLICY_META.disclaimer}
      </p>

      <div className="card" style={{ marginBottom: 16 }}>
        <h2>Conflicts between Plum&apos;s own pages</h2>
        <p className="small muted">When the fact needed for an answer is in this table, the agent flags it and escalates. It never picks a side.</p>
        <table>
          <thead><tr><th>ID</th><th>Topic</th><th>Passages</th><th>What differs</th><th>Agent rule</th></tr></thead>
          <tbody>
            {CONFLICTS.map((c) => (
              <tr key={c.id} id={c.id} className="anchor-target">
                <td style={{ whiteSpace: "nowrap" }}><b>{c.id}</b></td><td>{c.topic}</td>
                <td>{c.passages.map((p) => <a key={p} className="chip" href={`#${p}`}>{p}</a>)}</td>
                <td>{c.summary}</td><td className="small">{c.agent_rule}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="card" style={{ marginBottom: 16 }}>
        <h2>Known silences</h2>
        <ul className="list">{KNOWN_SILENCES.map((s, i) => <li key={i}>{s}</li>)}</ul>
      </div>

      {Object.entries(pages).filter(([code]) => code !== "RF").map(([code, pg]) => (
        <div className="card" key={code} style={{ marginBottom: 16 }}>
          <h2>{pg.title}</h2>
          <p className="small muted"><a href={pg.url} target="_blank" rel="noreferrer">{pg.url}</a> · retrieved {POLICY_META.retrieved_on}{code === "RP" && ` · identical text also at ${pages.RF.url}`}</p>
          {PASSAGES.filter((p) => p.page === code).map((p) => (
            <div key={p.id} id={p.id} className="anchor-target" style={{ padding: "8px 0", borderTop: "1px solid var(--line)" }}>
              <div><span className="chip">{p.id}</span> <b>{p.section}</b> <span className="muted small">tags: {p.tags.join(", ")}</span></div>
              <div className="excerpt">{p.excerpt}</div>
              {p.agent_note && <div className="small muted">Agent note: {p.agent_note}</div>}
            </div>
          ))}
        </div>
      ))}
    </>
  );
}
