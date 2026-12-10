import Console from "@/components/Console";
import { SAMPLE_INPUTS } from "@/lib/data";

export default function Home() {
  return (
    <>
      <h1>Support console</h1>
      <p className="lede">
        Paste one customer message and an optional order number. The agent classifies it, retrieves Plum&apos;s published policy,
        looks up the <b>mock</b> order, decides <b>answer / ask / escalate</b> with deterministic rules, drafts a cited reply and
        validates every claim. The result is always <b>Pending human review</b>; nothing is sent, refunded or cancelled.
      </p>
      <Console samples={SAMPLE_INPUTS} />
    </>
  );
}
