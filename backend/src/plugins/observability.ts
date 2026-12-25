import type { FastifyInstance, FastifyRequest } from "fastify";
import { performance } from "node:perf_hooks";

declare module "fastify" {
  interface FastifyRequest {
    observationStartedAt: number;
    operationId?: string;
  }
}

type RouteMetric = { count: number; errors: number; durationMs: number; maxDurationMs: number };
const routeMetrics = new Map<string, RouteMetric>();
const QUIET_ROUTES = new Set(["/api/health", "/api/system/readiness", "/api/metrics"]);
const SLOW_READ_MS = 1_000;

const safeSegment = (value: unknown): string | undefined =>
  typeof value === "string" && /^[A-Za-z0-9_-]{1,128}$/.test(value) ? value : undefined;

// Unmatched requests (404s, scanners) share one label so the metrics map stays bounded.
const routeLabel = (request: FastifyRequest): string =>
  (request.routeOptions?.url ?? "unmatched").replaceAll('"', "");

export const observabilityPlugin = async (app: FastifyInstance) => {
  app.addHook("onRequest", async (request) => {
    request.observationStartedAt = performance.now();
    request.operationId = safeSegment(request.headers["x-operation-id"] ?? request.headers["idempotency-key"]);
  });

  app.addHook("onResponse", async (request, reply) => {
    if (request.url.startsWith("/api/metrics")) return;
    const durationMs = Math.max(0, performance.now() - request.observationStartedAt);
    const route = routeLabel(request);
    const key = `${request.method} ${route}`;
    const current = routeMetrics.get(key) ?? { count: 0, errors: 0, durationMs: 0, maxDurationMs: 0 };
    current.count += 1;
    current.errors += reply.statusCode >= 500 ? 1 : 0;
    current.durationMs += durationMs;
    current.maxDurationMs = Math.max(current.maxDurationMs, durationMs);
    routeMetrics.set(key, current);
    const params = request.params as { projectId?: unknown } | undefined;
    // Health probes, UI polling and MCP reads arrive every few seconds; a fast,
    // successful read is counted in /api/metrics but logged at debug level, so
    // the info log (and its disk writes) holds mutations, errors and slow calls.
    // MCP tool calls are POSTs and are already recorded per call in the MCP
    // audit trail, so a fast successful one is routine traffic as well.
    const routineRead = (request.method === "GET" || request.method === "HEAD" || route === "/mcp") && reply.statusCode < 400 && durationMs < SLOW_READ_MS;
    const log = (QUIET_ROUTES.has(route) && reply.statusCode < 400) || routineRead ? request.log.debug.bind(request.log) : request.log.info.bind(request.log);
    log({
      event: "http_request_completed",
      requestId: request.requestId,
      operationId: request.operationId,
      projectId: safeSegment(params?.projectId),
      method: request.method,
      route,
      statusCode: reply.statusCode,
      durationMs: Number(durationMs.toFixed(2)),
    }, "Request completed");
  });
};

export const renderHttpMetrics = (): string => {
  const lines = [
    "# HELP projectbrain_http_requests_total Completed HTTP requests.",
    "# TYPE projectbrain_http_requests_total counter",
    "# HELP projectbrain_http_errors_total Completed HTTP requests with a 5xx response.",
    "# TYPE projectbrain_http_errors_total counter",
    "# HELP projectbrain_http_request_duration_ms_sum Sum of request duration in milliseconds.",
    "# TYPE projectbrain_http_request_duration_ms_sum counter",
    "# HELP projectbrain_http_request_duration_ms_max Maximum observed request duration in milliseconds.",
    "# TYPE projectbrain_http_request_duration_ms_max gauge",
  ];
  for (const [key, metric] of [...routeMetrics.entries()].sort(([left], [right]) => left.localeCompare(right))) {
    const separator = key.indexOf(" ");
    const method = key.slice(0, separator);
    const route = key.slice(separator + 1);
    const labels = `method="${method}",route="${route}"`;
    lines.push(`projectbrain_http_requests_total{${labels}} ${metric.count}`);
    lines.push(`projectbrain_http_errors_total{${labels}} ${metric.errors}`);
    lines.push(`projectbrain_http_request_duration_ms_sum{${labels}} ${metric.durationMs.toFixed(3)}`);
    lines.push(`projectbrain_http_request_duration_ms_max{${labels}} ${metric.maxDurationMs.toFixed(3)}`);
  }
  return `${lines.join("\n")}\n`;
};
