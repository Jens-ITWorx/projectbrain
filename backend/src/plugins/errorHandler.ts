import type { FastifyInstance } from "fastify";
import { getRequestId } from "./requestId.js";
import { errorEnvelope } from "../utils/envelope.js";

type NormalizedError = {
  code?: string;
  message: string;
  statusCode?: number;
};

const normalizeError = (error: unknown): NormalizedError => {
  if (error instanceof Error) {
    const maybeFastifyError = error as Error & {
      code?: string;
      statusCode?: number;
    };

    return {
      code: maybeFastifyError.code,
      message: maybeFastifyError.message,
      statusCode: maybeFastifyError.statusCode,
    };
  }

  return {
    message: "Internal server error",
  };
};

export const errorHandlerPlugin = async (app: FastifyInstance) => {
  app.setErrorHandler((error, request, reply) => {
    const normalizedError = normalizeError(error);
    const requestId = getRequestId(request);
    const statusCode =
      normalizedError.statusCode &&
      normalizedError.statusCode >= 400 &&
      normalizedError.statusCode < 600
        ? normalizedError.statusCode
        : 500;

    request.log.error({ err: error, requestId }, "Request failed");

    if (statusCode >= 500) {
      reply
        .status(statusCode)
        .send(
          errorEnvelope(
            "INTERNAL_SERVER_ERROR",
            "Internal server error",
            requestId,
          ),
        );
      return;
    }

    reply
      .status(statusCode)
      .send(
        errorEnvelope(
          normalizedError.code ?? "REQUEST_ERROR",
          normalizedError.message,
          requestId,
        ),
      );
  });

  app.setNotFoundHandler((request, reply) => {
    reply
      .status(404)
      .send(errorEnvelope("ROUTE_NOT_FOUND", "Route not found", getRequestId(request)));
  });
};
