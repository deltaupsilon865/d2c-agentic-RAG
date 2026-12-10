import { ORDERS, ORDERS_META } from "@/lib/data";
import { returnWindow } from "@/lib/decide";

export const metadata = { title: "Mock orders" };

export default function OrdersPage() {
  return (
    <>
      <h1>Mock orders <span className="pill neutral">MOCK</span></h1>
      <p className="lede">
        {ORDERS_META.label} As-of date {ORDERS_META.as_of_date}. Lookup is read-only. Unknown IDs return <code>not_found</code>, and{" "}
        <code>ORD-9999</code> simulates a tool timeout.
      </p>
      <div className="stack">
        {ORDERS.map((o) => {
          const w = returnWindow(o);
          const events = (o.fulfillment.events as { ts: string; status: string; location?: string; reason?: string }[] | undefined) ?? [];
          return (
            <div className="card" key={o.order_id} id={o.order_id}>
              <div className="row" style={{ justifyContent: "space-between" }}>
                <h2>{o.order_id} <span className="pill neutral">{o.fulfillment.status}</span></h2>
                <span className="muted small">{o.scenario}</span>
              </div>
              <table>
                <tbody>
                  <tr>
                    <th>Payment</th><td>{o.payment.method} · {o.payment.status} · COD fee ₹{o.payment.cod_fee}</td>
                    <th>Total</th><td>₹{o.order_total.toLocaleString("en-IN")}</td>
                    <th>Prior contacts</th><td>{o.customer.prior_contacts}</td>
                  </tr>
                  <tr>
                    <th>Carrier</th><td>{o.fulfillment.carrier ?? "—"} {o.fulfillment.awb ? `· ${o.fulfillment.awb}` : ""}</td>
                    <th>Courier EDD</th><td>{o.fulfillment.carrier_edd ?? "—"}</td>
                    <th>Return window</th><td>{w ? `${w.open ? "open" : "closed"}, ends ${w.endsOn}` : "—"}</td>
                  </tr>
                  <tr>
                    <th>Items</th>
                    <td colSpan={5}>{o.items.map((it) => `${it.qty}× ${it.name} @₹${it.unit_price}${it.is_free_gift ? " (free gift)" : ""}`).join(" · ")}</td>
                  </tr>
                </tbody>
              </table>
              {events.length > 0 && (
                <details style={{ marginTop: 8 }}>
                  <summary className="small">Tracking events ({events.length})</summary>
                  <ul className="list small">{events.map((e, i) => <li key={i}><code>{e.ts.slice(0, 16).replace("T", " ")}</code> {e.status} {e.location ? `· ${e.location}` : ""} {e.reason ? `· ${e.reason}` : ""}</li>)}</ul>
                </details>
              )}
              <details style={{ marginTop: 4 }}>
                <summary className="small">Raw JSON</summary>
                <pre className="mono" style={{ whiteSpace: "pre-wrap" }}>{JSON.stringify(o, null, 1)}</pre>
              </details>
            </div>
          );
        })}
      </div>
    </>
  );
}
