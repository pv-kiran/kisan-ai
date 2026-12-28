// Starts the local Supabase stack on its own Docker network.
// WARNING: the network asks for 127.0.0.1 binding, but Docker Desktop on Windows ignored it
// and the ports listen on all interfaces. See "Local database" in docs/SECURITY.md.
import { spawnSync } from "node:child_process";

const network = "kisan-local";
const run = (command, args, options = {}) =>
  spawnSync(command, args, { stdio: "inherit", ...options });

if (run("docker", ["network", "inspect", network], { stdio: "ignore" }).status !== 0) {
  const created = run("docker", [
    "network", "create",
    "--opt", "com.docker.network.bridge.host_binding_ipv4=127.0.0.1",
    network,
  ]);
  if (created.status !== 0) process.exit(created.status ?? 1);
}

// The CLI prints local keys after starting, so its normal output is discarded.
const started = run(process.execPath, [
  "node_modules/supabase/dist/supabase.js", "start",
  "--network-id", network,
  "--exclude", "realtime,storage-api,imgproxy,mailpit,postgres-meta,studio,edge-runtime,logflare,vector,supavisor",
], { stdio: ["inherit", "ignore", "inherit"], env: { ...process.env, DO_NOT_TRACK: "1" } });
process.exit(started.status ?? 1);
