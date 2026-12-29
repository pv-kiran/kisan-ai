import { getTarget } from "./target";

// Fails the whole run, before any test is collected, when the gateway is unusable.
export default async function requireGateway() {
  const { baseUrl, apiKey } = getTarget();
  const check = async (path: string, headers?: HeadersInit) => {
    try {
      const init = { headers, signal: AbortSignal.timeout(5_000) };
      return (await fetch(new URL(path, baseUrl), init)).status;
    } catch {
      return null;
    }
  };
  const fail = (reason: string) => {
    throw new Error(`test:ai needs the local gateway: ${reason}`);
  };

  const alive = await check("/health/liveliness");
  if (alive !== 200) {
    fail(
      `${alive === null ? "no answer" : `status ${alive}`} from ${new URL(baseUrl).origin}. ` +
        "Start Docker, then run `npm run ai:start`; see `npm run ai:status` and `npm run ai:logs`.",
    );
  }
  const models = await check("/v1/models", { authorization: `Bearer ${apiKey}` });
  if (models !== 200) {
    fail(
      "it is running but did not accept the key. LITELLM_API_KEY must equal the gateway's " +
        "LITELLM_MASTER_KEY; restart the gateway after changing it.",
    );
  }
}
