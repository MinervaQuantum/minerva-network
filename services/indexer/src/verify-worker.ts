// Compiles a Solidity standard-JSON input with a cached soljson build. Runs in a worker thread
// because solc-js blocks the event loop for several seconds per compilation.
import { createRequire } from "node:module";
import { parentPort, workerData } from "node:worker_threads";

const require = createRequire(import.meta.url);

interface Job {
  soljsonPath: string;
  input: Record<string, unknown>;
}

function run(job: Job) {
  const wrapper = require("solc/wrapper") as (soljson: unknown) => { compile: (input: string) => string; version: () => string };
  const soljson = require(job.soljsonPath);
  const solc = wrapper(soljson);
  const output = solc.compile(JSON.stringify(job.input));
  return { version: solc.version(), output: JSON.parse(output) as Record<string, unknown> };
}

try {
  parentPort?.postMessage({ ok: true, ...run(workerData as Job) });
} catch (error) {
  parentPort?.postMessage({ ok: false, error: error instanceof Error ? error.message : String(error) });
}
