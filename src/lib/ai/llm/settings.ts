import "server-only";

// The only models the app may ask for. One gateway deployment each, with no gateway fallback,
// so the provider model listed here is the one that answers.
export const MODELS = {
  "kisan-chat": {
    provider: "gemini",
    providerModel: "gemini-3.8-flash",
    quotaEnv: "LLM_CHAT_QUOTA",
  },
  "kisan-chat-backup": {
    provider: "groq",
    providerModel: "openai/gpt-oss-120b",
    quotaEnv: "LLM_BACKUP_QUOTA",
  },
} as const;

export type ModelAlias = keyof typeof MODELS;
export const DEFAULT_ROUTE: readonly ModelAlias[] = ["kisan-chat", "kisan-chat-backup"];

export const DEFAULT_SETTINGS = {
  attemptMs: 20_000, // one non-streaming attempt
  firstContentMs: 15_000, // streaming: until the first visible text
  idleMs: 15_000, // streaming: silence after that
  overallMs: 60_000, // the whole request, retries included
  maxInputTokens: 4_000, // estimated
  maxOutputTokens: 1_024, // includes the model's reasoning
  maxConcurrent: 2,
  backoffMs: 500,
  maxRetryAfterMs: 3_000, // a longer wait goes to the backup instead
};

export type Settings = typeof DEFAULT_SETTINGS;
