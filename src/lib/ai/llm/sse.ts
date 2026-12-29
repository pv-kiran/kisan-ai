import "server-only";

// Yields the data of each server-sent event. Chunks may split lines, events or characters.
export async function* readEvents(
  read: () => Promise<ReadableStreamReadResult<Uint8Array>>,
): AsyncGenerator<string> {
  const decoder = new TextDecoder();
  let buffer = "";
  let data: string[] = [];

  for (;;) {
    const { done, value } = await read();
    buffer += done ? decoder.decode() : decoder.decode(value, { stream: true });
    // Keep a trailing "\r" until we know whether "\n" follows it.
    const lines = buffer.split(/\r\n|\n|\r(?!$)/);
    buffer = lines.pop() ?? "";

    for (const line of lines) {
      if (line === "") {
        if (data.length) yield data.join("\n");
        data = [];
      } else if (line.startsWith("data:")) {
        data.push(line.slice(line.startsWith("data: ") ? 6 : 5));
      }
    }
    // An event without its closing blank line is incomplete and is dropped.
    if (done) return;
  }
}
