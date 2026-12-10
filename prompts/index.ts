import { PROMPTS_V1 } from "./v1";
import { PROMPTS_V2 } from "./v2";

export type PromptSet = typeof PROMPTS_V1;

/** Register new versions here after a documented failure (docs/FAILURES.md). */
const SETS: Record<string, PromptSet> = { v1: PROMPTS_V1, v2: PROMPTS_V2 };

export const getPrompts = (version: string): PromptSet => SETS[version] ?? PROMPTS_V1;
export const PROMPT_VERSIONS = Object.keys(SETS);
