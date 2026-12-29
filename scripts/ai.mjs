// Runs the local LiteLLM gateway: node scripts/ai.mjs start | stop | status | logs
import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";

const dir = "infrastructure/litellm";
const actions = {
  start: ["up", "--detach", "--wait", "--wait-timeout", "240"],
  stop: ["down"],
  status: ["ps", "--all"],
  logs: ["logs", "--tail", "100"],
};
const action = process.argv[2];
if (!(action in actions)) {
  console.error("Usage: node scripts/ai.mjs start|stop|status|logs");
  process.exit(2);
}

// A key already in the environment wins. Naming an env file also stops Compose from
// picking up any other one; the example file holds no value.
const secretFile = `${dir}/.env`;
const fromEnvironment = Boolean(process.env.LITELLM_MASTER_KEY);
const envFile = !fromEnvironment && existsSync(secretFile) ? secretFile : `${dir}/.env.example`;
if (action === "start" && !fromEnvironment && envFile !== secretFile) {
  console.error(`Create ${secretFile} from ${dir}/.env.example first.`);
  process.exit(1);
}

const result = spawnSync(
  "docker",
  ["compose", "--file", `${dir}/compose.yaml`, "--env-file", envFile, ...actions[action]],
  { stdio: "inherit" },
);
process.exit(result.status ?? 1);
