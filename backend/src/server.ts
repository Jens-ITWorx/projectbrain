import { buildApp } from "./app.js";
import { loadEnv } from "./config/env.js";
import { registerInProcessAnalysisWorker } from "./services/analysisWorkerWake.js";
import type { AnalysisWorkerHandle } from "./workers/analysisWorkerRuntime.js";

const env = loadEnv();
const app = await buildApp({ env });
let embeddedWorker: AnalysisWorkerHandle | undefined;

const shutdown = async (signal: string) => {
  app.log.info({ signal }, "Shutting down ProjectBrain API");
  registerInProcessAnalysisWorker(undefined);
  // A job still running is not awaited; its stale heartbeat re-queues it on
  // the next start, exactly as after a crash.
  void embeddedWorker?.stop();
  await app.close();
  process.exit(0);
};

process.on("SIGINT", () => {
  void shutdown("SIGINT");
});

process.on("SIGTERM", () => {
  void shutdown("SIGTERM");
});

try {
  await app.listen({ host: env.HOST, port: env.PORT });
  app.log.info(
    { host: env.HOST, port: env.PORT },
    "ProjectBrain API listening",
  );
  if (env.PROJECTBRAIN_ANALYSIS_WORKER_MODE === "embedded") {
    // One process instead of two: no second V8 heap or Prisma engine. Loaded
    // lazily so the separate-worker deployment does not pay for the import.
    const { startAnalysisWorker } = await import("./workers/analysisWorkerRuntime.js");
    embeddedWorker = startAnalysisWorker(env, { embedded: true, log: (event) => app.log.info(event, String(event.event ?? "analysis_worker")) });
    registerInProcessAnalysisWorker(embeddedWorker);
    app.log.info({ mode: "embedded" }, "Analysis worker started in the API process");
  }
} catch (error) {
  app.log.error(error, "ProjectBrain API failed to start");
  process.exit(1);
}
