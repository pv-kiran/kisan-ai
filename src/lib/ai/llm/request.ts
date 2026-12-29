import "server-only";

import { z } from "zod";

export const generationRequestSchema = z.strictObject({
  messages: z
    .array(
      z.strictObject({
        role: z.enum(["system", "user", "assistant"]),
        content: z.string().min(1).max(20_000),
      }),
    )
    .min(1)
    .max(32)
    .refine((messages) => messages.some((message) => message.role === "user")),
});

export type GenerationRequest = z.infer<typeof generationRequestSchema>;

// An estimate chosen to run high, not a tokenizer: three ASCII characters per token, one and a
// half tokens for every other character (Malayalam, Hindi), plus framing overhead.
export function estimateInputTokens({ messages }: GenerationRequest): number {
  let tokens = 100;
  for (const { content } of messages) {
    let ascii = 0;
    let other = 0;
    for (const char of content) {
      if (char.charCodeAt(0) < 128) ascii += 1;
      else other += 1;
    }
    tokens += 4 + Math.ceil(ascii / 3 + other * 1.5);
  }
  return tokens;
}
