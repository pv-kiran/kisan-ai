import { parentPort } from "node:worker_threads";

parentPort.postMessage({ ok: true, units: [{ text: 42 }], flags: [], extra: "x" });
