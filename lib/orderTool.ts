import { ORDERS } from "./data";
import type { OrderLookup } from "./types";

const ORDER_RE = /\bORD[-\s]?(\d{3,6})\b/gi;
const VALID_RE = /^ORD-\d{4}$/;

export const normaliseOrderId = (raw: string) => {
  const m = raw.trim().toUpperCase().match(/^ORD[-\s]?(\d+)$/);
  return m ? `ORD-${m[1]}` : raw.trim().toUpperCase();
};

/** All order numbers mentioned in the message plus the optional form field, de-duplicated. */
export function extractOrderRefs(message: string, field: string | null): string[] {
  const refs = new Set<string>();
  if (field && field.trim()) refs.add(normaliseOrderId(field));
  for (const m of message.matchAll(ORDER_RE)) refs.add(`ORD-${m[1]}`);
  return [...refs];
}

/**
 * READ-ONLY mock order lookup. Never mutates anything.
 * Simulated behaviours: unknown id → not_found; ORD-9999 → upstream timeout; malformed → invalid_id.
 */
export async function lookupOrder(orderId: string): Promise<OrderLookup> {
  const id = normaliseOrderId(orderId);
  if (!VALID_RE.test(id)) return { status: "invalid_id", order_id: id };
  if (id === "ORD-9999") return { status: "error", order_id: id, error: "UPSTREAM_TIMEOUT" };
  const order = ORDERS.find((o) => o.order_id === id);
  if (!order) return { status: "not_found", order_id: id };
  return { status: "ok", order: structuredClone(order) };
}
