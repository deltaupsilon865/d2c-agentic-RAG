export default async function Login({ searchParams }: { searchParams: Promise<{ next?: string; error?: string }> }) {
  const sp = await searchParams;
  return (
    <div className="card" style={{ maxWidth: 380, margin: "60px auto" }}>
      <h2>Demo access</h2>
      <p className="small muted">This demo is passcode-protected to protect the API budget.</p>
      <form method="post" action="/api/login" className="stack">
        <input type="hidden" name="next" value={sp.next ?? "/"} />
        <input type="password" name="passcode" placeholder="Passcode" autoFocus />
        {sp.error && <div className="flag high small">Wrong passcode.</div>}
        <button type="submit">Enter</button>
      </form>
    </div>
  );
}
