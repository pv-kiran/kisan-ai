import { describe, expect, it, vi } from "vitest";

import { generateCompletion, streamCompletion } from "@/lib/ai/llm/generate";
import { estimateInputTokens, type GenerationRequest } from "@/lib/ai/llm/request";
import { MODELS, type ModelAlias } from "@/lib/ai/llm/settings";

vi.mock("server-only", () => ({}));

// Four requests per model, eight in all. Retry and fallback are off, so one case is one request.
// Synthetic prompts only.
const ask = (content: string): GenerationRequest => ({ messages: [{ role: "user", content }] });
const cases = [
  { name: "English", stream: false, script: /[a-z]/i, prompt: "Reply with one short sentence: what is crop rotation?" },
  { name: "English", stream: true, script: /[a-z]/i, prompt: "Name three common kitchen garden vegetables." },
  { name: "Malayalam", stream: true, script: /[ഀ-ൿ]/, prompt: "നെൽകൃഷിയെക്കുറിച്ച് ഒരു ചെറിയ വാക്യം മലയാളത്തിൽ എഴുതുക." },
  { name: "Hindi", stream: false, script: /[ऀ-ॿ]/, prompt: "धान की खेती के बारे में हिन्दी में एक छोटा वाक्य लिखें।" },
];

async function send(alias: ModelAlias, request: GenerationRequest, stream: boolean) {
  const options = { route: [alias], retry: false };
  const started = performance.now();
  const elapsed = () => Math.round(performance.now() - started);
  if (!stream) {
    const result = await generateCompletion(request, options);
    return { ...result, firstTextMs: undefined, totalMs: elapsed() };
  }
  let content = "";
  let firstTextMs: number | undefined;
  for await (const event of streamCompletion(request, options)) {
    if (event.type === "delta") {
      firstTextMs ??= elapsed();
      content += event.text;
    } else if (event.type === "done") {
      return { ...event, ok: true as const, content, firstTextMs, totalMs: elapsed() };
    } else {
      return { ...event, ok: false as const, content, firstTextMs, totalMs: elapsed() };
    }
  }
  throw new Error("The stream ended without a result.");
}

describe.each(Object.keys(MODELS) as ModelAlias[])("%s", (alias) => {
  it.each(cases)("$name (stream: $stream)", async ({ name, prompt, stream, script }) => {
    const request = ask(prompt);
    const result = await send(alias, request, stream);
    const report = result.ok
      ? {
          finishReason: result.finishReason,
          usage: result.usage,
          estimatedInput: estimateInputTokens(request),
          reportedModel: result.model.reportedModel,
          text: result.content.slice(0, 200),
        }
      : { error: result.error, retryAfterMs: result.retryAfterMs };
  // One entry per request sent: outcome, gateway status and duration. No provider text.
  const { attempts } = result;
    console.log(
      JSON.stringify({ alias, name, stream, firstTextMs: result.firstTextMs, totalMs: result.totalMs, attempts, ...report }),
    );

    expect(result.ok).toBe(true);
    if (result.ok) expect(result.content).toMatch(script);
  });
});
