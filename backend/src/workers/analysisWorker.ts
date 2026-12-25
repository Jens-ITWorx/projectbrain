import { createServer } from "node:http";
import { loadEnv } from "../config/env.js";
import { prisma } from "../db/prisma.js";
import { startAnalysisWorker } from "./analysisWorkerRuntime.js";

// Standalone analysis worker (PROJECTBRAIN_ANALYSIS_WORKER_MODE=separate). The
// loop itself lives in analysisWorkerRuntime.ts so the API can embed it.
const env = loadEnv();
const worker = startAnalysisWorker(env);

const healthServer = createServer((request, response) => {
  if (request.url === "/wake" && request.method === "POST") {
    worker.wake();
    response.writeHead(202).end();
    return;
  }
  if (request.url !== "/health" && request.url !== "/healthz" && request.url !== "/ready") {
    response.writeHead(404).end();
    return;
  }
  const state = worker.status();
  response.writeHead(state.lastError ? 503 : 200, { "content-type": "application/json" });
  response.end(JSON.stringify({ status: state.status, component: "analysis-worker", activeJobId: state.activeJobId, lastError: state.lastError }));
});

// A running job is not awaited: its heartbeat goes stale and the next worker
// start re-queues it, exactly as after a crash.
const shutdown = async () => {
  healthServer.close();
  void worker.stop();
  await prisma.$disconnect();
  process.exit(0);
};
process.on("SIGINT", () => void shutdown());
process.on("SIGTERM", () => void shutdown());

healthServer.listen(env.PROJECTBRAIN_ANALYSIS_WORKER_PORT, env.HOST, () => {
  console.info(JSON.stringify({ event: "analysis_worker_started", port: env.PROJECTBRAIN_ANALYSIS_WORKER_PORT, mode: "separate" }));
});
