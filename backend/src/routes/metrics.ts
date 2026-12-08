import type { FastifyInstance } from "fastify";
import type { AppEnv } from "../config/env.js";
import { prisma } from "../db/prisma.js";
import { renderHttpMetrics } from "../plugins/observability.js";

export const registerMetricsRoutes = async (app: FastifyInstance, options: { env: AppEnv }) => {
  app.get("/api/metrics", async (_request, reply) => {
    let databaseReady = options.env.PROJECTBRAIN_DATA_SOURCE === "fixture" ? 1 : 0;
    let active = 0;
    let idle = 0;
    let maximum = 0;
    let probeDurationMs = 0;
    if (options.env.PROJECTBRAIN_DATA_SOURCE === "database") {
      const started = performance.now();
      try {
        const [connections, settings] = await Promise.all([
          prisma.$queryRaw<Array<{ state: string | null; count: bigint }>>`SELECT state, COUNT(*)::bigint AS count FROM pg_stat_activity WHERE datname = current_database() GROUP BY state`,
          prisma.$queryRaw<Array<{ setting: string }>>`SELECT setting FROM pg_settings WHERE name = 'max_connections'`,
        ]);
        active = Number(connections.find((item) => item.state === "active")?.count ?? 0);
        idle = Number(connections.find((item) => item.state === "idle")?.count ?? 0);
        maximum = Number(settings[0]?.setting ?? 0);
        databaseReady = 1;
      } catch {
        databaseReady = 0;
      } finally {
        probeDurationMs = performance.now() - started;
      }
    }
    const databaseMetrics = [
      "# HELP projectbrain_database_ready Whether the configured persistence dependency is reachable.",
      "# TYPE projectbrain_database_ready gauge",
      `projectbrain_database_ready ${databaseReady}`,
      "# HELP projectbrain_database_connections PostgreSQL connections for the current database.",
      "# TYPE projectbrain_database_connections gauge",
      `projectbrain_database_connections{state="active"} ${active}`,
      `projectbrain_database_connections{state="idle"} ${idle}`,
      `projectbrain_database_connections{state="maximum"} ${maximum}`,
      "# HELP projectbrain_database_probe_duration_ms Latest database observation duration.",
      "# TYPE projectbrain_database_probe_duration_ms gauge",
      `projectbrain_database_probe_duration_ms ${probeDurationMs.toFixed(3)}`,
    ].join("\n");
    return reply.type("text/plain; version=0.0.4; charset=utf-8").send(`${renderHttpMetrics()}${databaseMetrics}\n`);
  });
};
