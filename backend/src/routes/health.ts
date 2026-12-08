import type { FastifyInstance } from "fastify";
import type { AppEnv } from "../config/env.js";
import { getRequestId } from "../plugins/requestId.js";
import type { HealthResponse } from "../types/api.js";
import { successEnvelope } from "../utils/envelope.js";

type HealthRouteOptions = {
  env: AppEnv;
  version: string;
};

export const registerHealthRoutes = async (
  app: FastifyInstance,
  options: HealthRouteOptions,
) => {
  app.get("/api/health", async (request) => {
    const data: HealthResponse = {
      status: "ok",
      service: "projectbrain-api",
      version: options.version,
      environment: options.env.NODE_ENV,
    };

    return successEnvelope(data, getRequestId(request));
  });
};
