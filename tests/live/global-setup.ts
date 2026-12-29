import requireGateway from "../integration/litellm/global-setup";

// Nothing is sent unless the run is confirmed and both quotas are recorded.
export default async function requireApproval() {
  if (process.env.LLM_LIVE_CONFIRM !== "yes") {
    throw new Error(
      "test:ai:live sends real provider requests. Confirm quotas, billing off and data terms, then set LLM_LIVE_CONFIRM=yes.",
    );
  }
  const missing = ["LLM_CHAT_QUOTA", "LLM_BACKUP_QUOTA"].filter((name) => !process.env[name]);
  if (missing.length) throw new Error(`test:ai:live needs ${missing.join(" and ")}.`);
  await requireGateway();
}
