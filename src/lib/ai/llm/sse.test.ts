import { describe, expect, it, vi } from "vitest";

import { readEvents } from "./sse";

vi.mock("server-only", () => ({}));

async function events(bytes: Uint8Array, size: number) {
  let offset = 0;
  const out: string[] = [];
  const read = async (): Promise<ReadableStreamReadResult<Uint8Array>> => {
    if (offset >= bytes.length) return { done: true, value: undefined };
    const value = bytes.slice(offset, offset + size);
    offset += size;
    return { done: false, value };
  };
  for await (const data of readEvents(read)) out.push(data);
  return out;
}

const encode = (text: string) => new TextEncoder().encode(text);

describe("readEvents", () => {
  const source = "data: നമസ്കാരം\n\n: comment\n\ndata: किसान\r\n\r\ndata:a\ndata: b\n\ndata: [DONE]\n\n";

  // One byte at a time splits every Malayalam and Hindi character and every line ending.
  it.each([1, 2, 3, 5, 7, 1000])("reassembles events read %i bytes at a time", async (size) => {
    await expect(events(encode(source), size)).resolves.toEqual([
      "നമസ്കാരം",
      "किसान",
      "a\nb",
      "[DONE]",
    ]);
  });

  it("drops an event that was cut off", async () => {
    await expect(events(encode("data: whole\n\ndata: half"), 4)).resolves.toEqual(["whole"]);
  });
});
