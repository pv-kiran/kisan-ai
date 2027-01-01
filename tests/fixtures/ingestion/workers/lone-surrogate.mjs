import { parentPort } from "node:worker_threads";

// A parser reply holding a lone surrogate.
parentPort.postMessage({ ok: true, units: [{ text: "bad \ud800 text" }], flags: [] });
