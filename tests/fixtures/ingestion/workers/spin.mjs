// Never yields: only terminating the thread can stop it.
import { workerData } from "node:worker_threads";

const counter = new Int32Array(workerData.shared);
for (;;) Atomics.add(counter, 0, 1);
