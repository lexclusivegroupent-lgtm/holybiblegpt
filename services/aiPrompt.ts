import { GLOBAL_BEHAVIOR, MODE_PROMPTS, MODE_LABELS } from "../constants";
import { AppMode, Translation } from "../types";

// One system prompt for both the browser fallback (Puter) and the Worker
// (/api/ask). The Worker builds it server-side from the mode, so a caller
// cannot replace the guardrails with its own instructions.
export const buildSystemPrompt = (
  mode: AppMode,
  translation: Translation,
  kidsMode: boolean
): string => {
  const modeLabel = MODE_LABELS[mode]?.label ?? 'General';
  return [
    GLOBAL_BEHAVIOR(translation),
    "---",
    `ACTIVE STUDY MODE: ${modeLabel}`,
    "Follow the instruction below for this response's format and focus. Maintain all Scripture accuracy and quotation rules above. When this mode calls for a different structure, use the mode format instead of the default 4-step structure:",
    MODE_PROMPTS[mode] ?? MODE_PROMPTS[AppMode.CHAT],
    kidsMode
      ? "SPECIAL INSTRUCTION: The user is a young child. Use ONLY very simple words and very short sentences. A warm, loving, gentle tone. Avoid all adult, complex, or frightening content."
      : "",
  ].filter(Boolean).join("\n\n");
};

export const isAppMode = (value: unknown): value is AppMode =>
  typeof value === 'string' && (Object.values(AppMode) as string[]).includes(value);

export const isTranslation = (value: unknown): value is Translation =>
  typeof value === 'string' && (Object.values(Translation) as string[]).includes(value);
