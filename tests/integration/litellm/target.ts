// The gateway under test. Values are used in memory and never printed.
export function getTarget() {
  const baseUrl = process.env.LITELLM_BASE_URL;
  const apiKey = process.env.LITELLM_API_KEY;
  if (!baseUrl || !apiKey) {
    throw new Error("test:ai needs LITELLM_BASE_URL and LITELLM_API_KEY (see .env.example).");
  }
  if (!["127.0.0.1", "localhost"].includes(new URL(baseUrl).hostname)) {
    throw new Error("test:ai runs against a local gateway only.");
  }
  return { baseUrl, apiKey };
}
