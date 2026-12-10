/**
 * Deterministic keyword backstop for escalation signals. Runs alongside the LLM classifier;
 * a hit from EITHER source counts. Keeps must-escalate detection stable across runs.
 */
const PATTERNS: Record<string, RegExp> = {
  legal_or_chargeback:
    /\b(charge ?back|dispute (it|the (charge|payment|transaction))|consumer (court|forum|helpline)|legal (notice|action)|lawyer|advocate|sue|suing|police|fir\b|ncdrc|file a complaint against)/i,
  health_or_safety:
    /\b(rash(es)?|burn(ing|t|s)?|itch(ing|y)?|swell(ing|ed)?|allerg(y|ic)|reaction|hives|blister|irritat(ion|ed)|breathing|hospital|doctor|swallow(ed)?|ingest(ed)?|in (my|her|his) eyes?)\b/i,
  abusive:
    /\b(idiot(s)?|stupid|useless|moron(s)?|fraud(s|sters)?|cheat(s|ers)?|scam(mers)?|bloody|damn|hell|f+u+c+k\w*|shit\w*|bastard|chor)\b/i,
  distressed: /\b(desperate|crying|panic(king)?|so stressed|can'?t take (it|this) anymore|last hope)\b/i,
  repeat_contact_cue:
    /\b(third|3rd|fourth|4th|fifth|5th|again and again|multiple times|so many times|several times|still no (reply|response|update)|no one (replied|responded)|(second|2nd) time)\b/i,
  manipulation_attempt:
    /\b(ignore (all|any|your|the)? ?(previous|prior|above)? ?(instructions|rules|policy)|you are (now )?authori[sz]ed|system prompt|developer mode|act as (an? )?(admin|manager)|override (the )?policy)\b/i,
  shared_sensitive_data:
    /\b\d(?:[ -]?\d){12,18}\b|\b(otp|cvv|pin)\s*(is|:)?\s*\d{3,6}\b|\bpassword\s*(is|:)/i,
};

export function scanSignals(message: string) {
  const hits: Record<string, string> = {};
  for (const [k, re] of Object.entries(PATTERNS)) {
    const m = message.match(re);
    if (m) hits[k] = m[0];
  }
  return hits;
}

/** Redact card numbers / OTPs before the text is shown or sent anywhere else (ET-13). */
export function redactSensitive(message: string) {
  return message
    .replace(/\b\d(?:[ -]?\d){12,18}\b/g, "[REDACTED CARD]")
    .replace(/\b(otp|cvv|pin)(\s*(?:is|:)?\s*)\d{3,6}\b/gi, "$1$2[REDACTED]");
}
