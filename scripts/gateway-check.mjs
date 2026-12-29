// Checks the pinned gateway against fake providers on a network with no internet access.
// Uses a throwaway key and no provider keys. Usage: node scripts/gateway-check.mjs [report.json]
import { spawnSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

const dir = "infrastructure/litellm";
const work = mkdtempSync(join(tmpdir(), "kisan-gateway-"));
const container = "kisan-litellm-check";

// The real config, with both providers pointed at the stub and one model to test the rate limit.
const stubbed = readFileSync(`${dir}/config.yaml`, "utf8")
  .replace(/^( +)api_key: os\.environ\/(GEMINI|GROQ)_API_KEY$/gm,
    "$1api_key: stub-$2-key\n$1api_base: http://127.0.0.1:9999")
  .replace(/^( +)rpm: 10$/gm, "$1rpm: 1000")
  .replace(/^( +)tpm: 8000$/gm, "$1tpm: 1000000")
  .replace("\nrouter_settings:", `
  - model_name: probe-limited
    litellm_params: {model: groq/openai/gpt-oss-20b, api_key: stub-key, api_base: "http://127.0.0.1:9999", rpm: 1}

router_settings:`);
if ((stubbed.match(/api_base/g) ?? []).length !== 3) throw new Error("Stub config is incomplete.");
writeFileSync(join(work, "config.yaml"), stubbed);
writeFileSync(join(work, "override.yaml"), `
services:
  litellm:
    container_name: ${container}
    ports: !reset []
    networks: [sealed]
    volumes: !override
      - ${JSON.stringify(`${join(work, "config.yaml").replaceAll("\\", "/")}:/app/config.yaml:ro`)}
      - ${JSON.stringify(`${resolve("tests/gateway").replaceAll("\\", "/")}:/probe:ro`)}
networks:
  sealed:
    internal: true
`);

const env = { ...process.env, LITELLM_MASTER_KEY: `sk-${randomBytes(24).toString("hex")}`,
  GEMINI_API_KEY: "", GROQ_API_KEY: "" };
const docker = (args, options = {}) =>
  spawnSync("docker", args, { env, encoding: "utf8", maxBuffer: 20_000_000, ...options });
const compose = (...args) =>
  docker(["compose", "-p", container, "--env-file", `${dir}/.env.example`,
    "-f", `${dir}/compose.yaml`, "-f", join(work, "override.yaml"), ...args], { stdio: "inherit" });

try {
  if (compose("up", "--detach", "--wait", "--wait-timeout", "300").status !== 0) {
    throw new Error("The gateway did not start.");
  }
  docker(["exec", "--detach", container, "python", "/probe/stub.py"]);
  spawnSync(process.execPath, ["-e", "setTimeout(() => {}, 2000)"]);
  const probe = docker(["exec", container, "python", "/probe/probe.py"], { timeout: 400_000 });
  if (probe.status !== 0) throw new Error(`Probe failed:\n${probe.stderr}`);
  const report = JSON.parse(probe.stdout);
  if (process.argv[2]) writeFileSync(process.argv[2], JSON.stringify(report, null, 2));

  console.log(`internet from the container: ${report.egress}`);
  for (const r of report.results) {
    console.log(`${r.model} ${r.case}${r.stream ? " stream" : ""}: status ${r.status}, ` +
      `upstream calls ${r.upstream}${r.retryAfter ? `, retry-after ${r.retryAfter}` : ""}`);
  }
  const hidden = report.results.filter((r) => r.upstream > 1);
  const logs = docker(["logs", container]);
  const leaked = `${logs.stdout}${logs.stderr}`.includes(env.LITELLM_MASTER_KEY);
  console.log(`hidden retries: ${hidden.length} | key in gateway logs: ${leaked}`);
  // The fake provider keys must not reach URLs, logs or error replies.
  const fakeKey = /stub-(GEMINI|GROQ)-key/;
  const exposed = {
    urls: report.results.filter((r) => r.keyInUrl).length,
    logs: fakeKey.test(`${logs.stdout}${logs.stderr}`),
    replies: report.results.filter((r) => fakeKey.test(r.body)).length,
  };
  console.log(`provider key in URLs: ${exposed.urls} | in logs: ${exposed.logs} | in replies: ${exposed.replies}`);
  if (report.egress !== "blocked" || hidden.length || leaked || exposed.urls || exposed.logs ||
    exposed.replies) process.exitCode = 1;
} finally {
  compose("down", "--volumes");
  rmSync(work, { recursive: true, force: true });
}
