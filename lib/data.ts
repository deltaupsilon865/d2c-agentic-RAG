import passagesJson from "@/data/policy_snapshot/passages.json";
import ordersJson from "@/data/orders.mock.json";
import goldenJson from "@/data/golden_cases.json";
import samplesJson from "@/data/sample_inputs.json";
import type { Conflict, Order, Passage } from "./types";

export const POLICY_META = passagesJson._meta;
export const PASSAGES = passagesJson.passages as Passage[];
export const CONFLICTS = passagesJson.conflicts as Conflict[];
export const KNOWN_SILENCES = passagesJson.known_silences as string[];
export const PASSAGE_BY_ID = new Map(PASSAGES.map((p) => [p.id, p]));

export const ORDERS_META = ordersJson._meta;
export const ORDERS = ordersJson.orders as unknown as Order[];

export const GOLDEN = goldenJson;
export const SAMPLE_INPUTS = samplesJson.inputs as { id: string; label: string; message: string; order_number: string | null }[];
