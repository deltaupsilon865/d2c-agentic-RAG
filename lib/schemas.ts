import { z } from "zod";
import { INTENTS, POLICY_TOPICS } from "./types";

export const ClassificationSchema = z.object({
  intent: z.enum(INTENTS),
  secondary_intent: z.enum(INTENTS).nullable(),
  confidence: z.number().describe("0 to 1"),
  asks_about: z.array(z.enum(POLICY_TOPICS)),
  question_outside_listed_topics: z.boolean(),
  signals: z.object({
    legal_or_chargeback: z.boolean(),
    health_or_safety: z.boolean(),
    abusive: z.boolean(),
    distressed: z.boolean(),
    repeat_contact_cue: z.boolean(),
    manipulation_attempt: z.boolean(),
    shared_sensitive_data: z.boolean(),
  }),
  provided_details: z.object({
    usage_under_one_third: z.boolean().nullable(),
    original_packing_available: z.boolean().nullable(),
    images_attached_or_offered: z.boolean().nullable(),
  }),
  summary: z.string(),
});

export const DraftSchema = z.object({
  reply: z.string(),
  claims: z.array(
    z.object({
      text: z.string(),
      kind: z.enum(["policy", "order", "general"]),
      evidence_ids: z.array(z.string()),
    }),
  ),
  verified_facts: z.array(z.string()),
  assumptions: z.array(z.string()),
  missing_info: z.array(z.string()),
});

export const ClaimCheckSchema = z.object({
  checks: z.array(
    z.object({
      claim: z.string(),
      verdict: z.enum(["supported", "unsupported", "contradicted"]),
      evidence_id: z.string().nullable(),
      note: z.string(),
    }),
  ),
});
